import { describe, expect, it, vi } from "vitest";
import { createOaspAnchorCommands } from "./oasp-anchors.ts";
import { parseSessionHydrateResult } from "./hydrate.ts";

describe("createOaspAnchorCommands", () => {
  it("lists, prefetches, forks, and drops semantic anchors with bearer auth", async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({
          url,
          method: init?.method ?? "GET",
          ...(typeof init?.body === "string" ? { body: init.body } : {}),
        });
        if (url.endsWith("/oasp/anchors")) {
          return new Response(
            JSON.stringify({
              available: true,
              semantic_v1: true,
              anchors: [
                {
                  boundary_id: "auto_post_think@261120",
                  token_pos: 261120,
                  tier: "l1",
                  kind: "reasoning_cut",
                  auto_detected: true,
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.endsWith("/oasp/anchors/prefetch")) {
          return new Response(
            JSON.stringify({ ok: true, already_resident: false }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.endsWith("/oasp/anchors/fork")) {
          return new Response(
            JSON.stringify({
              ok: true,
              boundary_id: "auto_post_think@261120",
              engine_ctx_id: "ctx_fork_1",
              session: {
                session_id: "web-fork-1",
                profile_id: "local",
                workspace_root: "/tmp/ws",
                title: "Research · auto_post_think@261120",
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ ok: true, dropped: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    ) as unknown as typeof fetch;

    const commands = createOaspAnchorCommands({
      endpoint: "ws://127.0.0.1:18765/api/ui-protocol/ws",
      token: "secret-tok",
      fetch: fetchMock,
    });

    const listed = await commands.list("web-3092d299");
    expect(listed.available).toBe(true);
    expect(listed.semantic_v1).toBe(true);
    expect(listed.anchors[0]?.boundary_id).toBe("auto_post_think@261120");

    const prefetched = await commands.prefetch("web-3092d299", {
      boundary_id: "auto_post_think@261120",
    });
    expect(prefetched.ok).toBe(true);

    const forked = await commands.fork("web-3092d299", {
      boundary_id: "auto_post_think@261120",
    });
    expect(forked.session.session_id).toBe("web-fork-1");

    const dropped = await commands.drop(
      "web-3092d299",
      "auto_post_think@261120",
      true,
    );
    expect(dropped.dropped).toBe(true);

    expect(calls.map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual([
      "GET /api/sessions/web-3092d299/oasp/anchors",
      "POST /api/sessions/web-3092d299/oasp/anchors/prefetch",
      "POST /api/sessions/web-3092d299/oasp/anchors/fork",
      "POST /api/sessions/web-3092d299/oasp/anchors/drop",
    ]);
  });

  it("propagates server error payloads cleanly", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ error: "anchor not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const commands = createOaspAnchorCommands({
      endpoint: "ws://127.0.0.1:18765/api/ui-protocol/ws",
      fetch: fetchMock,
    });

    await expect(commands.drop("web-1", "missing_anchor")).rejects.toThrow(
      "anchor not found",
    );
  });
});

describe("parseSessionHydrateResult usage decoding", () => {
  it("preserves semantic KV usage fields on v3-slim hydrated messages", () => {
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
          usage: {
            input_tokens: 5280,
            output_tokens: 412,
            cache_read_tokens: 261120,
            semantic_boundary_id: "auto_post_think@261120",
            semantic_restored_tokens: 261120,
            semantic_anchor_count: 23,
            tok_per_s: 99.7,
          },
        },
      ],
      turn_state: { running: false },
    });

    expect(result?.messages?.[0]?.usage).toEqual({
      input_tokens: 5280,
      output_tokens: 412,
      cache_read_tokens: 261120,
      semantic_boundary_id: "auto_post_think@261120",
      semantic_restored_tokens: 261120,
      semantic_anchor_count: 23,
      tok_per_s: 99.7,
    });
  });
});
