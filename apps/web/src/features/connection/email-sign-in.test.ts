import { describe, expect, it, vi } from "vitest";
import { sendSignInCode, verifySignInCode } from "./email-sign-in.ts";

const answer = (status: number, body?: unknown) =>
  vi.fn().mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
    }),
  );
const ENDPOINT = "http://core.test";

describe("email-code sign-in", () => {
  it("hands back Core's token and names each refusal", async () => {
    const fetchImpl = answer(200, { ok: true, token: "session-token" });
    expect(
      await verifySignInCode(ENDPOINT, "wang@example.com", "424242", {
        fetchImpl,
      }),
    ).toEqual({ ok: true, token: "session-token" });
    expect(String(fetchImpl.mock.calls[0]![0])).toBe(
      "http://core.test/api/auth/verify",
    );
    const verify = (status: number, body?: unknown) =>
      verifySignInCode(ENDPOINT, "wang@example.com", "1", {
        fetchImpl: answer(status, body),
      });
    expect(await verify(200, { ok: false })).toMatchObject({
      kind: "wrong-code",
    });
    expect(await verify(503)).toMatchObject({ kind: "unavailable" });
    expect(
      await sendSignInCode(ENDPOINT, "wang@example.com", {
        fetchImpl: answer(200, { ok: false }),
      }),
    ).toMatchObject({ kind: "no-mail" });
  });
});
