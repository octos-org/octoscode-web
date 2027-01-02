import { reportChunk } from "../../../test-fixtures/workspace.ts";
import { it, expect } from "vitest";
import { parseSessionFileReadResult as parse } from "../src/session.ts";

it("round-trips a valid base64 chunk and rejects wrong encoding or offsets", () => {
  expect(parse({ ...reportChunk })).toEqual(reportChunk);
  for (const change of [{ encoding: "utf8" }, { offset: -1 }])
    expect(parse({ ...reportChunk, ...change })).toBeNull();
});
