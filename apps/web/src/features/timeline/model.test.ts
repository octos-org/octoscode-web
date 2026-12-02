import { describe, expect, it } from "vitest";
import { foldNotification, type TimelineEntry } from "./model.ts";

describe("timeline projection", () => {
  it("treats a direct user interruption as a stopped turn", () => {
    const timeline = foldNotification([], {
      jsonrpc: "2.0",
      method: "turn/error",
      params: {
        session_id: "coding:local:main",
        turn_id: "turn-1",
        code: "interrupted",
        message: "Interrupted by user",
      },
    });
    expect(timeline.at(-1)).toMatchObject({
      latestTurnOutcome: "interrupted",
      status: "info",
    });
  });

  it("keeps the real Core persisted answer final when later-sequenced deltas arrive", () => {
    let entries: TimelineEntry[] = [];
    let seq = 1;
    const segment = "turn-1:assistant:iteration:2";
    function project(type: string, data: Record<string, unknown>) {
      entries = foldNotification(entries, {
        jsonrpc: "2.0",
        method: "projection/envelope",
        params: {
          session_id: "coding:local:main",
          thread_id: "thread-1",
          turn_id: "turn-1",
          seq: seq++,
          payload: { type, data },
        },
      });
    }
    function delta(text: string, segmentId = segment) {
      project("assistant_delta", { text, assistant_segment_id: segmentId });
    }

    for (const text of ["ST", "REAM", "_", "ORDER"]) delta(text);
    project("assistant_persisted", {
      text: "STREAM_ORDER_FIRST_COMPLETE",
      assistant_segment_id: segment,
      meta: { message_id: "message-1" },
    });
    for (const text of ["_F", "IR", "ST", "_COMP", "L", "ETE"]) delta(text);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      body: "STREAM_ORDER_FIRST_COMPLETE",
      status: "complete",
    });
    // Another segment in the same still-active turn is independent.
    delta("Next segment", "next");
    expect(entries.at(-1)).toMatchObject({
      body: "Next segment",
      status: "running",
    });
  });
});
