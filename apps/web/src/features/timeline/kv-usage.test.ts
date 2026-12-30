import {
  slimMessage,
  session_id,
  usage,
} from "../../../../../test-fixtures/hydrate.ts";
import { turnNotification } from "../../test-fixtures/turn-notification.ts";
import { expect, it } from "vitest";
import {
  CORE_UI_METHODS,
  parseSessionHydrateResult,
} from "@octos-org/octoscode-client/protocol";
import { foldNotification, timelineFromHydrate } from "./model.ts";
import { formatCompactTokens, kvCacheBadgeStats } from "./turn-summary.ts";

const cached = {
  input_tokens: 1000,
  output_tokens: 200,
  cache_read_tokens: 99000,
  semantic_boundary_id: "octos_turn_end",
  semantic_restored_tokens: 99000,
  semantic_anchor_count: 12,
  tok_per_s: 88.2,
};

it.each([
  [usage, 98, "261K"],
  [cached, 99, "99K"],
] as const)(
  "keeps %s usage identical across live completion and slim history",
  (raw, hitPercent, compactTokens) => {
    const done = turnNotification(
      CORE_UI_METHODS.TURN_COMPLETED,
      session_id,
      "trn-1",
      { usage: raw },
    );
    const end = foldNotification([], done).find(
      (e) => e.id === "terminal:trn-1",
    );
    const hydrated = parseSessionHydrateResult(slimMessage(raw))!;
    expect(hydrated.messages?.[0]?.usage).toEqual(raw);
    const reply = timelineFromHydrate(hydrated).find(
      (e) => e.kind === "assistant",
    );
    const {
      semantic_boundary_id: boundaryId,
      semantic_anchor_count: anchorCount,
      cache_read_tokens: cachedTokens,
      tok_per_s: tokPerS,
    } = raw;
    for (const stats of [end?.turnUsage, reply?.turnUsage]) {
      expect(stats).toEqual({
        input: raw.input_tokens,
        output: raw.output_tokens,
        cacheRead: cachedTokens,
        semanticBoundaryId: boundaryId,
        semanticRestoredTokens: raw.semantic_restored_tokens,
        semanticAnchorCount: anchorCount,
        tokPerS,
      });
      expect(kvCacheBadgeStats(stats)).toEqual({
        cachedTokens,
        hitPercent,
        compactTokens,
        boundaryId,
        anchorCount,
        tokPerS,
      });
    }
  },
);

it("formats token counts without claiming a hit rate for uncached turns", () => {
  expect([1250000, 1000000, 840].map((n) => formatCompactTokens(n))).toEqual([
    "1.3M",
    "1M",
    "840",
  ]);
  expect(kvCacheBadgeStats({ input: 100, output: 20 })).toBeNull();
});
