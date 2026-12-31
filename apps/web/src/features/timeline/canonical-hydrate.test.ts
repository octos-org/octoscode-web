import { turnNotification } from "../../test-fixtures/turn-notification.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseSessionHydrateResult } from "../../../../../packages/client/src/hydrate.ts";
import * as replay from "../../../../../test-fixtures/replay.ts";
import { event } from "../../../../../test-fixtures/hydrate.ts";
import { backgroundSessionState } from "../session/background-session-status.ts";
import { timelineActivity } from "./entry-model.ts";
import {
  foldNotification,
  timelineFromHydrate as timelineFromSlimHydrate,
} from "./model.ts";
import { timelineFromCanonicalHydrate as timelineFromHydrate } from "./canonical-hydrate.ts";

describe("canonical hydrate recovery", () => {
  it.each(["turn/steer_applied", "turn/follow_up_applied"])(
    "splits the answer at %s",
    (method) => {
      const segment = (method: string, text: string) =>
        turnNotification(method, "s", "same", { text });
      const events = [
        segment("message/delta", "Earlier text"),
        segment(method, "New instruction"),
        segment("message/delta", "Revised reply"),
      ];
      const entries = events.reduce<Parameters<typeof foldNotification>[0]>(
        (rows, notice) => foldNotification(rows, notice),
        [],
      );
      expect(entries.map(({ kind, body }) => [kind, body])).toEqual([
        ["assistant", "Earlier text"],
        ["user", "New instruction"],
        ["assistant", "Revised reply"],
      ]);
      expect(entries[0]?.status).toBe("complete");
    },
  );

  // Replayed entries carry wall-clock start/end stamps. Tests that build the
  // same snapshot twice must compare equal, so pin the clock for the file.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(1_700_000_000_000);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("restores an interrupted unpersisted prompt, partial answer, and error instead of an empty conversation", () => {
    const data = replay.interrupted();
    const restored = timelineFromHydrate(data);
    expect(restored.map((entry) => [entry.kind, entry.body])).toEqual([
      ["user", "Investigate the failure"],
      ["assistant", "I found the first cause"],
      ["system", "Connection closed before turn completed"],
    ]);
    expect(restored.every((entry) => entry.status !== "running")).toBe(true);
    expect(timelineFromHydrate(data)).toEqual(restored);
  });

  it("keeps a restored prompt ahead of its streaming reply after an earlier turn", () => {
    const data = replay.live();
    expect(timelineFromHydrate(data).map((row) => row.body)).toEqual([
      "First question",
      "First answer",
      "Next question",
      "Partial reply",
    ]);
  });

  it("reconstructs event order without duplicating durable messages, reasoning, tools, or same-turn steers", () => {
    const fullOutput = "x".repeat(220);
    const data = replay.steered(fullOutput);
    const entries = timelineFromHydrate(data);
    expect(entries.map((entry) => [entry.kind, entry.body])).toEqual([
      ["user", "Question"],
      ["reasoning", "Before tool"],
      ["tool", fullOutput],
      ["user", "Also test it"],
      ["user", "Also test it"],
      ["reasoning", "After tool"],
      ["assistant", "The answer"],
      ["system", ""],
    ]);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
    expect(timelineFromHydrate(data)).toEqual(entries);
    const late = foldNotification(entries, {
      jsonrpc: "2.0",
      method: "projection/envelope",
      params: event(11, "assistant_delta", { text: "late" }),
    });
    expect(late).toEqual(entries);
  });

  it("materializes an in-flight tool entry when tool/progress arrives after a mid-turn reconnect", () => {
    const entries = foldNotification([], {
      jsonrpc: "2.0",
      method: "tool/progress",
      params: {
        session_id: "s",
        turn_id: "trn_live",
        tool_call_id: "call_1496_0",
        message: "[extract/batch_1] Writing… (512 chars)\n",
      },
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: "tool:trn_live:call_1496_0",
      kind: "tool",
      status: "running",
      body: "[extract/batch_1] Writing… (512 chars)\n",
    });
    expect(timelineActivity(entries, "trn_live")).toBe("Running Working step…");
  });

  it("reconstructs active_tools and turn_state timing from slim session/hydrate", () => {
    const parsed = parseSessionHydrateResult({
      session: { session_id: "s", message_count: 1 },
      messages: [
        {
          id: "msg_1",
          seq: 1,
          turn_id: "trn_live",
          role: "user",
          content: "Deep research this",
          created_at: "2026-12-30T20:45:54.000Z",
        },
      ],
      turn_state: {
        session_id: "s",
        running: true,
        active_turn_id: "trn_live",
        started_at: "2026-12-30T20:45:53.000Z",
        pending_approvals: [],
        pending_questions: [],
        has_model_activity: true,
        active_tools: [
          {
            tool_call_id: "call_1496_0",
            name: "workflow_run",
            arguments_preview: '{"workflow":"deep_research"}',
            latest_progress: "[prepare] Preparing workflow `deep_research`…",
            status: "running",
            started_at: "2026-12-30T20:50:04.000Z",
          },
        ],
      },
      approval_scopes: [],
    });
    expect(parsed).not.toBeNull();
    const entries = timelineFromSlimHydrate(parsed!);
    expect(entries.find((e) => e.kind === "user")?.turnStartedAtMs).toBe(
      Date.parse("2026-12-30T20:45:53.000Z"),
    );
    expect(entries.find((e) => e.kind === "user")?.turnHasModelActivity).toBe(
      true,
    );
    const tool = entries.find((e) => e.kind === "tool");
    expect(tool).toMatchObject({
      title: "workflow_run",
      status: "running",
      body: "[prepare] Preparing workflow `deep_research`…",
    });
    expect(timelineActivity(entries, "trn_live")).toBe("Running workflow_run…");
  });

  it("clears stale earlier failure once a later slim turn completes on the server", () => {
    const parsed = parseSessionHydrateResult({
      session: { session_id: "s", message_count: 4 },
      messages: [
        {
          id: "msg_1",
          seq: 1,
          turn_id: "trn_failed",
          role: "user",
          content: "First try",
          created_at: "2026-12-30T23:32:55.000Z",
        },
        {
          id: "msg_2",
          seq: 2,
          turn_id: "trn_failed",
          role: "error",
          content: "turn stream ended unexpectedly",
          created_at: "2026-12-30T23:32:55.100Z",
        },
        {
          id: "msg_3",
          seq: 3,
          turn_id: "trn_done",
          role: "user",
          content: "Try again",
          created_at: "2026-12-31T00:00:27.000Z",
        },
        {
          id: "msg_4",
          seq: 4,
          turn_id: "trn_done",
          role: "assistant",
          content: "Completed report",
          created_at: "2026-12-31T00:08:16.000Z",
        },
      ],
      turn_state: {
        session_id: "s",
        running: false,
        pending_approvals: [],
        pending_questions: [],
      },
      approval_scopes: [],
    });
    expect(parsed).not.toBeNull();
    expect(parsed!.turns?.map((t) => [t.turn_id, t.state])).toEqual([
      ["trn_failed", "errored"],
      ["trn_done", "completed"],
    ]);
    const entries = timelineFromSlimHydrate(parsed!);
    expect(
      backgroundSessionState({ active: null, pending: [] }, false, entries),
    ).toBe("completed");
  });
});
