import { describe, expect, it } from "vitest";
import { diffCsv } from "./diff-csv.ts";
import { diffLines } from "./diff-lines.ts";
import {
  DeliveryBytesCache,
  deliveryVersionsByPath,
} from "./delivery-versions.ts";
import type { TimelineEntry } from "../timeline/entry-model.ts";

const entry = (id: string, media: string[], sizes: Record<string, number>) =>
  // Only the fields the version derivation reads.
  ({
    id,
    kind: "assistant",
    media,
    attachmentSizes: sizes,
  }) as unknown as TimelineEntry;

describe("delivery versions (N84)", () => {
  it("keeps only multiply-delivered paths, in session order", () => {
    const map = deliveryVersionsByPath([
      entry("e1", ["/w/result.md"], { "/w/result.md": 10 }),
      entry("e2", ["/w/notes.txt"], {}),
      entry("e3", ["/w/result.md"], { "/w/result.md": 14 }),
    ]);
    expect(map.get("/w/notes.txt")).toBeUndefined();
    expect(map.get("/w/result.md")!.map((v) => v.key)).toEqual([
      "/w/result.md#e1",
      "/w/result.md#e3",
    ]);
  });

  it("evicts the oldest shelf entries beyond the cap", () => {
    const cache = new DeliveryBytesCache(2);
    for (const key of ["a", "b", "c"]) cache.set(key, key);
    expect([cache.get("a"), cache.get("c")]).toEqual([undefined, "c"]);
  });

  it("diffLines marks real adds and removes in order", () => {
    expect(diffLines("a\nb\nc", "a\nx\nc")).toEqual([
      { type: "same", text: "a" },
      { type: "remove", text: "b" },
      { type: "add", text: "x" },
      { type: "same", text: "c" },
    ]);
  });

  it("diffCsv locates changed cells and row additions, quotes intact", () => {
    const diff = diffCsv(
      'name,qty\n"a,1",2\nend,3',
      'name,qty\n"a,1",5\nend,3\nnew,9',
    );
    expect(diff!.changes).toEqual([
      { row: 1, col: 1, before: "2", after: "5" },
    ]);
    expect([diff!.addedRows, diff!.removedRows]).toEqual([1, 0]);
  });
});
