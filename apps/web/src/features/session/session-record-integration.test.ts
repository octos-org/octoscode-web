import { turnNotification } from "../../test-fixtures/turn-notification.ts";
import { describe, expect, it } from "vitest";
import {
  CORE_UI_METHODS,
  type SessionHydrateResult,
} from "@octos-org/octoscode-client";
import { SessionDeletionFence } from "./session-deletion-fence.ts";
import { studioNoteForTurn } from "../notebook/studio-presets.ts";
import {
  deferred,
  enqueue,
  envelope,
  flush,
  harness,
  hydrate,
  open,
  rows,
  expectStarts,
  terminal,
} from "./session-record-test-fixture.ts";

// Real SessionRecordManager + controller + runtime on one pooled client
// (ADR 0020, ADR 0005). Guarded chains: hydrate/live identity reconciliation
// (no lost or doubled prose across rehydrate), eviction/close publication,
// history-lease atomicity and fencing, caller-UUID admission and twin
// folding, background FIFO drain, loss freeze without ambiguous replay, and
// recovery superseded by epoch/client/evict/abort or a scope mismatch.
describe("SessionRecordManager real record/controller/runtime integration", () => {
  it("saves only the successful Studio turn while its background queue drains", async () => {
    const h = harness();
    const notebook = await open(h, "A");
    const other = await open(h, "B");
    h.manager.select(notebook.scope);
    const saved: string[] = [];
    const generate = (turnId: string) =>
      notebook.controller.enqueueTurn({
        turnId,
        text: "Generate a briefing",
        onCompleted(id, timeline) {
          const result = studioNoteForTurn(
            timeline,
            id,
            "[Studio: Briefing Doc]",
            "Briefing",
          );
          if (result) saved.push(result.contentMarkdown);
        },
      });
    expect(generate("brief")).toBe(true);
    enqueue(notebook, "follow-up");
    h.manager.select(other.scope);
    h.client.emit(
      envelope("A", "brief", 1, "assistant_delta", {
        text: "# Report\nBird count",
      }),
    );
    h.client.emit(terminal("A", "brief", 2));
    expect(saved).toEqual(["# Report\nBird count"]);
    h.client.emit(
      envelope("A", "follow-up", 3, "assistant_delta", { text: "Nia" }),
    );
    h.client.emit(terminal("A", "follow-up", 4));
    expect(generate("stopped")).toBe(true);
    h.client.emit(
      envelope("A", "stopped", 5, "assistant_delta", { text: "Partial" }),
    );
    h.client.emit(
      envelope("A", "stopped", 6, "turn_terminal", { outcome: "interrupted" }),
    );
    expect(saved).toEqual(["# Report\nBird count"]);
    h.manager.suspendRecords();
  });

  it("isolates workspaces sharing an ID and folds the owning turn exactly once", async () => {
    const h = harness({ presentation: true });
    const defaults = h.client.openedFor;
    h.client.openedFor = (id, cwd = "") => ({
      ...defaults(id),
      workspace_root: cwd,
      session_ref: cwd,
      cursor: { stream: cwd, seq: 1 },
    });
    h.client.hydratedFor = (id, ref = "") =>
      hydrate(id, { cursor: { stream: ref, seq: 1 } });
    const a = await open(h, "A", "/A");
    const b = await open(h, "A", "/B");
    h.manager.select(a.scope);
    h.client.emit(turnNotification(CORE_UI_METHODS.TURN_STARTED, "A", "B1"));
    h.client.emit(envelope("A", "B1", 1, "user_message", { text: "B1" }, "/B"));
    expect(h.view.timeline).toEqual([]);
    expect(a.controller.activeTurnOwnership()).toBe("none");
    h.manager.select(b.scope);
    expect(rows(b)).toEqual([["user:B1", "B1"]]);
    h.manager.select(a.scope);
    enqueue(a, "A1");
    expect(a.controller.enqueueTurn({ turnId: "A1", text: "duplicate" })).toBe(
      false,
    );
    h.client.emit(envelope("A", "A1", 1, "user_message", { text: "A1" }, "/A"));
    const delta = envelope(
      "A",
      "A1",
      2,
      "assistant_delta",
      { text: "hello" },
      "/A",
    );
    h.client.emit(delta);
    h.client.emit(delta);
    h.client.emit(
      turnNotification(CORE_UI_METHODS.MESSAGE_DELTA, "A", "A1", {
        text: "hello",
      }),
    );
    h.client.emit(
      envelope("A", "A1", 3, "turn_terminal", { outcome: "completed" }, "/A"),
    );
    h.client.emit(turnNotification(CORE_UI_METHODS.TURN_COMPLETED, "A", "A1"));
    await flush();
    expectStarts(h.client, "A/A1");
    expect(rows(a)).toEqual([
      ["user:A1", "A1"],
      ["assistant:A1:default", "hello"],
      ["terminal:A1", ""],
    ]);
    expect(h.view.timeline).toEqual(a.timeline);
  });

  it("freezes all records on loss, ignores old RPC rejection, and resumes A2 only after ready then A3 after A2 terminal", async () => {
    const h = harness({ presentation: true });
    const a = await open(h, "A");
    h.manager.select(a.scope);
    const oldRpc = deferred<unknown>();
    h.client.startGate = ({ turn_id }) =>
      turn_id === "A1" ? oldRpc.promise : Promise.resolve({});
    enqueue(a, "A1");
    enqueue(a, "A2");
    enqueue(a, "A3");
    const b = await open(h, "B");
    h.manager.select(b.scope);
    h.client.setStatus("disconnected");
    expect(a.runtime.currentAuthority()).toBeNull();
    expect(b.runtime.currentAuthority()).toBeNull();
    oldRpc.reject(new Error("old socket lost"));
    await flush();
    expect(a.queue.snapshot()).toEqual({
      active: { turnId: "A1", text: "A1" },
      pending: [
        { turnId: "A2", text: "A2" },
        { turnId: "A3", text: "A3" },
      ],
    });
    const recovery = deferred<SessionHydrateResult>();
    h.client.hydratedFor = (id) =>
      id === "A" ? recovery.promise : hydrate(id);
    h.client.setStatus("connected");
    const recovered = h.manager.recoverRecords(new AbortController().signal);
    await flush();
    expectStarts(h.client, "A/A1");
    expect(b.runtime.currentAuthority()).toBeNull();
    recovery.resolve(
      hydrate("A", {
        cursor: { stream: "A", seq: 9 },
        turns: [{ turn_id: "A1", state: "interrupted" }],
        messages: [
          {
            seq: 1,
            role: "user",
            content: "A1",
            turn_id: "A1",
            persisted_at: "",
            media: [],
          },
        ],
      }),
    );
    expect((await recovered).map((result) => result.state)).toEqual([
      "rehydrated",
      "rehydrated",
    ]);
    expectStarts(h.client, "A/A1", "A/A2");
    // Upstream v0.10.0 renders the hydrated interrupted A1 as a stopped row.
    const resumedRows = [
      ["user:A1", "A1"],
      ["terminal:A1", "This turn was stopped before it completed."],
      ["user:A2", "A2"],
    ];
    expect(rows(a)).toEqual(resumedRows);
    h.client.emit(terminal("A", "A2", 10));
    await flush();
    expectStarts(h.client, "A/A1", "A/A2", "A/A3");
    expect(rows(a)).toEqual([
      ...resumedRows,
      ["terminal:A2", ""],
      ["user:A3", "A3"],
    ]);
    expect(h.view.timeline).toEqual(b.timeline);
    expect(b.timeline).toEqual([]);
    expect(h.client.opens.at(-2)?.after).toEqual({ stream: "A", seq: 1 });
  });

  it("fences deleting and deleted sessions from opening, ready events, and reconnect recovery", async () => {
    const fence = new SessionDeletionFence();
    expect(fence.begin("S1")).toBe(true);
    expect(fence.begin("S1")).toBe(false);
    expect(fence.isRetired("S1")).toBe(true);
    fence.abort("S1");
    expect(fence.isRetired("S1")).toBe(false);
    expect(fence.begin("S1")).toBe(true);
    fence.confirm("S1");
    fence.abort("S1");
    expect(fence.isRetired("S1")).toBe(true);

    const h = harness({
      presentation: true,
      isSessionRetired: (id) => fence.isRetired(id),
    });
    const live = await open(h, "live");
    h.manager.select(live.scope);
    const racingHydrate = deferred<SessionHydrateResult>();
    h.client.hydratedFor = (id) =>
      id === "doomed" ? racingHydrate.promise : hydrate(id);
    const opening = open(h, "doomed");
    await flush();
    expect(fence.begin("doomed")).toBe(true);
    racingHydrate.resolve(hydrate("doomed"));
    await expect(opening).rejects.toThrow(/being deleted/);
    expect(h.manager.records().map((r) => r.scope.sessionId)).toEqual(["live"]);

    fence.confirm("live");
    h.client.setStatus("disconnected");
    h.client.setStatus("connected");
    const opensBefore = h.client.opens.length;
    expect(
      await h.manager.recoverRecords(new AbortController().signal),
    ).toEqual([]);
    expect(h.client.opens).toHaveLength(opensBefore);
    fence.clear();
    expect(fence.isRetired("S1")).toBe(false);
  });
});
