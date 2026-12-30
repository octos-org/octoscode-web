import { expect, it, vi } from "vitest";
import { createOaspAnchorCommands } from "./oasp-anchors.ts";
import { parseSessionHydrateResult } from "./hydrate.ts";

const endpoint = "ws://127.0.0.1:18765/api/ui-protocol/ws";
const boundary_id = "auto_post_think@261120";
const anchor = {
  boundary_id,
  token_pos: 261120,
  tier: "l1",
  kind: "reasoning_cut",
  auto_detected: true,
};

it("authenticates all semantic anchor operations and propagates server errors", async () => {
  const session_id = "web-1";
  const listed = { available: true, semantic_v1: true, anchors: [anchor] };
  const fork = {
    ok: true,
    boundary_id,
    engine_ctx_id: "ctx_fork_1",
    session: {
      session_id: "web-fork-1",
      profile_id: "local",
      workspace_root: "/tmp/ws",
      title: "Research · " + boundary_id,
    },
  };
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json(listed))
    .mockResolvedValueOnce(Response.json({ ok: true, already_resident: false }))
    .mockResolvedValueOnce(Response.json(fork))
    .mockResolvedValueOnce(Response.json({ ok: true, dropped: true }))
    .mockResolvedValueOnce(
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
  expect(
    fetch.mock.calls.map(([url, init]) => {
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        "Bearer secret-tok",
      );
      return [init?.method, String(url)];
    }),
  ).toEqual([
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

it("preserves semantic KV usage on hydrated v3-slim messages", () => {
  const usage = {
    input_tokens: 5280,
    output_tokens: 412,
    cache_read_tokens: 261120,
    semantic_boundary_id: boundary_id,
    semantic_restored_tokens: 261120,
    semantic_anchor_count: 23,
    tok_per_s: 99.7,
  };
  const result = parseSessionHydrateResult({
    session: { session_id: "web-1" },
    messages: [
      {
        id: "m1",
        seq: 1,
        role: "assistant",
        content: "Done.",
        created_at: "2026-12-26T12:00:00Z",
        turn_id: "t1",
        usage,
      },
    ],
    turn_state: { running: false },
  });
  expect(result?.messages?.[0]?.usage).toEqual(usage);
});
