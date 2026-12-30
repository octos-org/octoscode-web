import {
  session_id,
  listed,
  fork,
  boundary_id,
} from "../../../test-fixtures/hydrate.ts";
import { httpResponses } from "../tests/fixtures/http.ts";
import { expect, it } from "vitest";
import { createOaspAnchorCommands } from "./oasp-anchors.ts";

const endpoint = "ws://127.0.0.1:18765/api/ui-protocol/ws";
it("authenticates all semantic anchor operations and propagates server errors", async () => {
  const { fetch, requests } = httpResponses(
    Response.json(listed),
    Response.json({ ok: true, already_resident: false }),
    Response.json(fork),
    Response.json({ ok: true, dropped: true }),
    Response.json({ error: "anchor not found" }, { status: 404 }),
  );
  const api = createOaspAnchorCommands({
    endpoint,
    token: "secret-tok",
    fetch,
  });
  expect(await api.list(session_id)).toEqual(listed);
  expect((await api.prefetch(session_id, { boundary_id })).ok).toBe(true);
  expect(await api.fork(session_id, { boundary_id })).toEqual(fork);
  expect((await api.drop(session_id, boundary_id, true)).dropped).toBe(true);
  const base = "http://127.0.0.1:18765/api/sessions/web-1/oasp/anchors";
  for (const req of requests)
    expect(req.headers.get("Authorization")).toBe("Bearer secret-tok");
  expect(requests.map((r) => [r.method, r.url])).toEqual([
    ["GET", base],
    ["POST", base + "/prefetch"],
    ["POST", base + "/fork"],
    ["POST", base + "/drop"],
  ]);
  const anonymous = createOaspAnchorCommands({ endpoint, fetch });
  await expect(anonymous.drop(session_id, "missing_anchor")).rejects.toThrow(
    "anchor not found",
  );
});
