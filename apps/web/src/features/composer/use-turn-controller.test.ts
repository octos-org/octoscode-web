import { turnNotification } from "../../test-fixtures/turn-notification.ts";
import { describe, expect, it, vi } from "vitest";
import {
  OctosUiProtocolError,
  OctosUiRequestTimeoutError,
} from "@octos-org/octoscode-client";
import type { TimelineEntry } from "../timeline/model.ts";
import type { NotebookTurnSelection } from "../notebook/use-notebook.ts";
import {
  createQueueBackedTurnController,
  type TurnControllerDependencies,
} from "./use-turn-controller.ts";
import { PromptTurnQueue } from "./turn-queue.ts";
import { deferred } from "../../test-fixtures/deferred.ts";
import { turnClient } from "../../test-fixtures/connected-client.ts";

// The REAL queue-backed controller over a recording client: what is sent, in
// what order, and who owns the live turn. Each case is a race that shipped or
// a protocol boundary (docs/protocol.md "Turn ownership during Session
// navigation", ADR 0019, runtime review 2026-09-15 P1): one turn/start per
// prompt, FIFO never crossing a turn Core may still be running, a lost or
// late answer read as unknown rather than rejected, ownership never carried
// to a replacement transport. Before changing the controller, expect these to
// fail if a prompt could be sent twice, skipped, or sent over another turn.
describe("queue-backed turn controller async authority", () => {
  it("restores rejected active-only text instead of starting a new turn", async () => {
    const restore = vi.fn();
    const { controller, start } = renderController({
      canSteerActiveOnly: () => true,
      onTurnNotSentRestore: restore,
      steer: async ({ markSent }) => {
        markSent();
        throw new OctosUiProtocolError(-32600, "turn ended");
      },
    });
    controller.enqueuePrompt("question");
    await Promise.resolve();
    const prompt = {
      turnId: "37972cea-5591-4a58-9061-6f6b15b8d260",
      text: "clarification",
    };
    expect(controller.submitTurn(prompt)).toBe(true);
    await Promise.resolve();
    expect(restore).toHaveBeenCalledWith(prompt, "session-a");
    expect(controller.snapshot().pending).toHaveLength(0);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("moves only a chosen queued text into the exact live Notebook turn", async () => {
    const selection: NotebookTurnSelection = {
      groundingMode: "hybrid",
      sourceIds: ["s"],
    };
    const received: string[] = [];
    const { controller, activeTurnId, start, interrupt } = renderController({
      notebookGrounding: () => selection,
      canSteerActiveOnly: () => true,
      steer: async ({ expectedTurnId, text, markSent }) => {
        markSent();
        received.push(text);
        return { steered: true, turn_id: expectedTurnId };
      },
    });
    controller.enqueuePrompt("question");
    await Promise.resolve();
    const owner = activeTurnId();
    controller.enqueuePrompt("next");
    controller.enqueuePrompt("clarification");
    const id = controller.snapshot().pending[1]!.turnId;
    expect(controller.steerQueued(id, "previous")).toBe(false);
    expect(controller.steerQueued(id, owner)).toBe(true);
    expect(controller.steerQueued(id, owner)).toBe(false);
    await Promise.resolve();
    expect(received).toEqual(["clarification"]);
    expect(activeTurnId()).toBe(owner);
    expect(controller.snapshot().pending.map((p) => p.text)).toEqual(["next"]);
    expect(interrupt).not.toHaveBeenCalled();
    expect(start).toHaveBeenCalledTimes(1);
    controller.observeSteerDropped(
      turnNotification("turn/steer_dropped", "session-a", owner, {
        reason: "interrupted",
        inputs: ["clarification"],
      }),
    );
    expect(controller.snapshot().pending.map((p) => p.text)).toEqual([
      "clarification",
      "next",
    ]);
  });

  it("keeps a Notebook message queued if steering could start a new turn or change its sources", async () => {
    let activeOnly = false;
    let source = "one";
    const { controller } = renderController({
      notebookGrounding: () => ({
        groundingMode: "strict_sources",
        sourceIds: [source],
      }),
      canSteerActiveOnly: () => activeOnly,
      steer: vi.fn(),
    });
    controller.enqueuePrompt("question");
    await Promise.resolve();
    expect(controller.canSteerText(undefined)).toBe(false);
    activeOnly = true;
    expect(controller.canSteerText(undefined)).toBe(true);
    source = "two";
    expect(controller.canSteerText(undefined)).toBe(false);
    controller.enqueuePrompt("with the second source");
    expect(controller.canSteerQueued(controller.snapshot().pending[0]!)).toBe(
      false,
    );
  });

  it("keeps each queued Notebook selection through edits and session switches", () => {
    const ids = ["ridge"];
    let selection: NotebookTurnSelection | null = {
      groundingMode: "strict_sources",
      sourceIds: ids,
    };
    const { controller, start } = renderController({
      notebookGrounding: () => selection,
    });
    controller.enqueueTurn({ turnId: "first", text: "field note" });
    controller.enqueueTurn({ turnId: "second", text: "which tag?" });
    ids.pop();
    controller.enqueueTurn({ turnId: "third", text: "no sources" });
    selection = null;
    controller.enqueueTurn({ turnId: "fourth", text: "ordinary question" });
    controller.settleTurn("first");
    selection = { groundingMode: "hybrid", sourceIds: ["lagoon"] };
    controller.settleTurn("second");
    controller.settleTurn("third");
    const requests = start.mock.calls.map(([input]) => input);
    expect(requests).toMatchObject([
      {
        turn_id: "first",
        grounding_mode: "strict_sources",
        source_ids: ["ridge"],
      },
      {
        turn_id: "second",
        grounding_mode: "strict_sources",
        source_ids: ["ridge"],
      },
      { turn_id: "third", grounding_mode: "strict_sources", source_ids: [] },
      { turn_id: "fourth" },
    ]);
    expect(requests[3]).not.toHaveProperty("grounding_mode");
    expect(requests[3]).not.toHaveProperty("source_ids");
  });

  it("treats a start timeout as an unknown outcome instead of a rejection", async () => {
    const start = deferred<void>();
    const harness = renderController();
    harness.start.mockReturnValueOnce(start.promise);

    harness.controller.enqueuePrompt("slow server");
    const turnId = harness.activeTurnId();
    start.reject(new OctosUiRequestTimeoutError("turn/start"));

    await vi.waitFor(() => {
      expect(harness.timeline).toContainEqual(
        expect.objectContaining({
          kind: "system",
          title: "Turn start timed out",
        }),
      );
    });
    // The queue must not advance into a turn that may still be running,
    // and recovery surfaces immediately so the UI is not stuck on Starting….
    expect(harness.controller.snapshot().active?.turnId).toBe(turnId);
    expect(harness.controller.turnRecoveryNow()).toMatchObject({
      turnId,
      phase: "unknown",
    });
    expect(harness.states).toEqual(["dispatching"]);
    // N79: Octos never acknowledged it, so the page may offer the text again.
    await harness.controller.retryTurnRecovery();
    expect(harness.controller.turnRecoveryNow()).toEqual({
      turnId,
      phase: "unknown",
    });

    // Server-side activity proves acceptance, promotes the dispatch, and clears recovery.
    expect(harness.controller.confirmTurnAccepted(turnId)).toBe(true);
    expect(harness.controller.turnRecoveryNow()).toBeNull();
    expect(harness.controller.dispatchingTurnIdNow()).toBeNull();
    expect(harness.controller.activeTurnOwnership()).toBe("local-owner");
    expect(harness.states).toEqual(["dispatching", "accepted"]);
    await harness.controller.retryTurnRecovery();
    expect(harness.controller.turnRecoveryNow()?.acknowledged).toBe(true);

    // The terminal event then settles the queue as usual.
    harness.controller.settleTurn(turnId, "completed");
    expect(harness.controller.snapshot().active).toBeNull();
  });

  it("does not send interrupt while turn/start is still dispatching", async () => {
    const start = deferred<void>();
    const harness = renderController();
    harness.start.mockReturnValueOnce(start.promise);

    harness.controller.enqueuePrompt("start slowly");
    await harness.controller.interrupt();

    expect(harness.interrupt).not.toHaveBeenCalled();
    expect(harness.timeline).toContainEqual(
      expect.objectContaining({
        kind: "system",
        title: "Turn is still starting",
      }),
    );

    start.resolve(undefined);
    await vi.waitFor(() => {
      expect(harness.controller.activeTurnOwnership()).toBe("local-owner");
    });
    await harness.controller.interrupt();
    expect(harness.interrupt).toHaveBeenCalledTimes(1);
  });

  it("restores an interrupted prompt on its OWN session's terminal, never another session's", async () => {
    let session = "session-a";
    const restored: string[] = [];
    const harness = renderController({
      sessionId: () => session,
      onInterruptPromptRestore: (prompt) => restored.push(prompt),
    });
    harness.controller.enqueuePrompt("  draft a  ");
    await vi.waitFor(() => {
      expect(harness.controller.activeTurnOwnership()).toBe("local-owner");
    });
    const turnA = harness.activeTurnId();
    await harness.controller.interrupt();

    // The user switched to session B before A's terminal round-tripped.
    session = "session-b";
    harness.controller.settleTurn("turn-b");
    expect(restored).toEqual([]);

    // A's own terminal still finds its stashed prompt (nothing was lost).
    session = "session-a";
    harness.controller.settleTurn(turnA);
    expect(restored).toEqual(["draft a"]);
  });
});

/**
 * One `octos serve` can be shared by the octoscode terminal client and this
 * browser client on the SAME session. The server keeps ONE turn slot per
 * session, so whoever is second is refused. These cover the two ways this app
 * learns that the turn slot is occupied: the live `turn/started` it
 * receives through the server's per-session fan-out, and the refusal of its
 * own `turn/start`.
 */
describe("another attached client owns the session's turn", () => {
  const OTHER_TURN = "3f1a9c52-4d1b-4c2e-8f6a-0b7d21e9c4aa";

  const turnStarted = (turnId: string, sessionId = "session-a") =>
    turnNotification("turn/started", sessionId, turnId);

  it("adopts a live turn this app holds nothing for, using this tab's receipts to identify local sends", () => {
    // Adoption is display only: it never dispatches, never crosses sessions,
    // and never stomps a turn this app may still own. Only one turn can be
    // active server-side, so a foreign start over ours means our view is
    // stale; hydrate reconciles that with the full ownership rules.
    for (const [sentHere, origin] of [
      [false, "adopted"],
      [true, "local"],
      [null, "unknown"],
    ] as const) {
      const idle = renderController({
        wasTurnSentHere: () => sentHere,
      });
      idle.controller.observeSteerDropped(turnStarted(OTHER_TURN, "session-b"));
      expect(idle.controller.snapshot().active).toBeNull();
      idle.controller.observeSteerDropped(turnStarted(OTHER_TURN));
      expect(idle.controller.snapshot().active).toMatchObject({
        turnId: OTHER_TURN,
        origin,
      });
      expect(idle.controller.snapshot().pending).toHaveLength(0);
    }

    const busy = renderController();
    busy.controller.enqueuePrompt("mine");
    const mine = busy.activeTurnId();
    busy.controller.observeSteerDropped(turnStarted(mine));
    expect(busy.controller.snapshot().active?.origin).toBeUndefined();
    busy.controller.observeSteerDropped(turnStarted(OTHER_TURN));
    expect(busy.controller.snapshot().active?.turnId).toBe(mine);
  });
});

function renderController(overrides: Partial<TurnControllerDependencies> = {}) {
  const { client, start, interrupt } = turnClient();
  let timeline: TimelineEntry[] = [];
  const states: string[] = [];
  const current: TurnControllerDependencies = {
    client: () => client,
    sessionId: () => "session-a",
    canEnqueue: () => true,
    canStart: () => true,
    canInterrupt: () => true,
    canGetTurnState: () => true,
    setTimeline: (update) => {
      timeline = typeof update === "function" ? update(timeline) : update;
    },
    setConnectionError: vi.fn(),
    onDispatchState: ({ state }) => states.push(state),
    ...overrides,
  };
  const controller = createQueueBackedTurnController({
    queueRef: { current: new PromptTurnQueue() },
    dependenciesRef: { current },
  });
  return {
    controller,
    start,
    interrupt,
    states,
    get timeline() {
      return timeline;
    },
    activeTurnId: () => controller.snapshot().active!.turnId,
  };
}
