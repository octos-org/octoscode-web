import { describe, expect, it } from "vitest";
import { parseTurnStateGetResult } from "../src/turn-state.ts";
import { supportsTurnStateGet } from "../src/interaction.ts";
import { makeCaps } from "./fixtures/caps.ts";

const base = {
  session_id: "coding:local:main",
  turn_id: "turn-1",
  state: "unknown",
};

describe("Core rc.9 turn/state/get narrow contract", () => {
  it("accepts lifecycle metadata and ignores unrelated context extensions", () => {
    const lifecycle = {
      ...base,
      state: "completed",
      started_at: "2026-09-14T00:00:00Z",
      completed_at: "2026-09-14T00:00:01Z",
      thread_id: "thread-1",
      committed_seqs: [0, 1],
    };
    expect(
      parseTurnStateGetResult({
        ...structuredClone(lifecycle),
        context: { future: true },
      }),
    ).toEqual(lifecycle);
  });

  it("requires both negotiated feature and an advertised method without a denial", () => {
    const method = "turn/state/get";
    const features = ["state.turn_state_get.v1"];
    const methods = [method];
    const caps = makeCaps({ methods, features });
    expect(supportsTurnStateGet(caps)).toBe(true);
    const unsupported = [{ method, reason: "feature_not_negotiated" }];
    for (const missing of [
      undefined,
      makeCaps({ methods, features: [] }),
      makeCaps({ features }),
      { ...caps, unsupported },
    ]) {
      expect(supportsTurnStateGet(missing)).toBe(false);
    }
  });
});
