import { describe, expect, it } from "vitest";
import { diffLines } from "./diff-lines.ts";
import { DeliveryBytesCache } from "./delivery-versions.ts";

describe("delivery versions (N84)", () => {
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
});
