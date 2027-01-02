import { httpResponses } from "../tests/fixtures/http.ts";
import { describe, expect, it } from "vitest";
import { createAdminCommands, parseAccess } from "./admin.ts";

describe("Core administration client", () => {
  it("trusts Core's portal over the role, and the role only without one", () => {
    const user = { id: "chen", email: "chen@example.com", role: "admin" };
    const portal = { kind: "admin", can_access_admin_portal: false };
    expect(parseAccess({ user, portal })?.admin).toBe(false);
    expect(parseAccess({ user })).toMatchObject({
      admin: true,
      adminToken: false,
    });
    expect(parseAccess({ user: { ...user, role: "user" } })?.admin).toBe(false);
  });

  it("sends the token as a bearer header and says why Core refused", async () => {
    const { fetch, requests } = httpResponses(
      Response.json(
        {
          code: "already_rotated",
          message: "x".repeat(900),
        },
        { status: 409 },
      ),
    );
    const admin = createAdminCommands({
      endpoint: "ws://core.test/api/ui-protocol/ws",
      token: "admin-secret",
      fetch,
    });
    const refusal = await admin.loginLink("user-1").catch((error) => error);
    expect(refusal).toMatchObject({
      kind: "conflict",
      code: "already_rotated",
    });
    expect(refusal.serverMessage).toHaveLength(300);
    const { url, headers } = requests[0]!;
    expect(String(url)).toBe("http://core.test/api/admin/users/login-link");
    expect(headers.get("Authorization")).toBe("Bearer admin-secret");
    for (const [status, kind] of [
      [401, "signed-out"],
      [403, "forbidden"],
      [404, "unsupported"],
    ] as const) {
      const failed = createAdminCommands({
        endpoint: "http://core.test",
        fetch: httpResponses(new Response(null, { status })).fetch,
      });
      await expect(failed.users()).rejects.toMatchObject({ kind });
    }
  });
});
