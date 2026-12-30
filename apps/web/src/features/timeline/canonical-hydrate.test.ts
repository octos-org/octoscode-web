import { turnNotification } from "../../test-fixtures/turn-notification.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as replay from "../../../../../test-fixtures/replay.ts";
import { event } from "../../../../../test-fixtures/hydrate.ts";
import { foldNotification } from "./model.ts";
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
});
