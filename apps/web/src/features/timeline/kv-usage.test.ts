import { describe, expect, it } from "vitest";
import { CORE_UI_METHODS } from "@octos-org/octospace-client/protocol";
import { foldNotification, timelineFromHydrate } from "./model.ts";
import { formatCompactTokens, kvCacheBadgeStats } from "./turn-summary.ts";

describe("OASP semantic KV turn usage decoding", () => {
  it("decodes nested params.usage on TURN_COMPLETED including semantic KV fields", () => {
    const entries = foldNotification([], {
      jsonrpc: "2.0",
      method: CORE_UI_METHODS.TURN_COMPLETED,
      params: {
        turn_id: "trn-1",
        usage: {
          input_tokens: 5280,
          output_tokens: 640,
          cache_read_tokens: 261120,
          semantic_boundary_id: "auto_post_think@261120",
          semantic_restored_tokens: 261120,
          semantic_anchor_count: 23,
          tok_per_s: 99.7,
        },
      },
    });
    const terminal = entries.find((entry) => entry.id === "terminal:trn-1");
    expect(terminal?.turnUsage).toEqual({
      input: 5280,
      output: 640,
      cacheRead: 261120,
      semanticBoundaryId: "auto_post_think@261120",
      semanticRestoredTokens: 261120,
      semanticAnchorCount: 23,
      tokPerS: 99.7,
    });

    const kv = kvCacheBadgeStats(terminal?.turnUsage);
    expect(kv).toEqual({
      cachedTokens: 261120,
      hitPercent: 98,
      compactTokens: "261K",
      boundaryId: "auto_post_think@261120",
      anchorCount: 23,
      tokPerS: 99.7,
    });
  });

  it("attaches hydrated turnUsage onto assistant entries and formats compact tokens", () => {
    const entries = timelineFromHydrate({
      session_id: "web-1",
      cursor: { stream: "web-1", seq: 1 },
      messages: [
        {
          seq: 1,
          role: "assistant",
          content: "Answer",
          persisted_at: "2026-12-26T12:00:00Z",
          turn_id: "t1",
          media: [],
          usage: {
            input_tokens: 1000,
            output_tokens: 200,
            cache_read_tokens: 99000,
            semantic_boundary_id: "octos_turn_end",
            semantic_restored_tokens: 99000,
            semantic_anchor_count: 12,
            tok_per_s: 88.2,
          },
        },
      ],
    });
    const assistant = entries.find((entry) => entry.kind === "assistant");
    expect(kvCacheBadgeStats(assistant?.turnUsage)).toEqual({
      cachedTokens: 99000,
      hitPercent: 99,
      compactTokens: "99K",
      boundaryId: "octos_turn_end",
      anchorCount: 12,
      tokPerS: 88.2,
    });
    expect(formatCompactTokens(1_250_000)).toBe("1.3M");
    expect(formatCompactTokens(1_000_000)).toBe("1M");
    expect(formatCompactTokens(840)).toBe("840");
    expect(kvCacheBadgeStats({ input: 100, output: 20 })).toBeNull();
  });
});
