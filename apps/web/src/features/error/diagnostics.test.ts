import { describe, expect, it } from "vitest";
import { buildDiagnosticsReport } from "./diagnostics.tsx";

describe("buildDiagnosticsReport (N76)", () => {
  it("redacts tokens, home-folder usernames and bearer credentials", () => {
    const report = buildDiagnosticsReport({
      serverVersion: "2.1.0",
      connection: {
        endpoint: "http://127.0.0.1:50080",
        status: "error",
        error:
          "connect ws://10.0.0.2:50080/api/ui-protocol/ws?token=fake-token-123&auth_token=abc from /home/alice/projects/app: Bearer sk-live-9f2 rejected",
        recovery: {
          phase: "required",
          detail:
            "hydrate failed in /Users/bob/work/repo with access_token=zzz",
        },
      },
      diagnostics: [{ method: "session/open", cwd: "/home/alice/app" }],
      session: {
        session_id: "coding:api:web-00000000-0000-0000-0000-000000000000",
        active_profile_id: "coding",
        capabilities: { methods: ["session/open"] },
      },
    });
    expect(report).toContain('"web_version"');
    expect(report).toContain('"core_version": "2.1.0"');
    expect(report).toContain('"endpoint": "http://127.0.0.1:50080"');
    expect(report).toContain('"session_id"');
    expect(report).not.toContain("fake-token-123");
    expect(report).not.toContain("auth_token=abc");
    expect(report).not.toContain("sk-live-9f2");
    expect(report).not.toContain("access_token=zzz");
    expect(report).not.toContain("/home/alice");
    expect(report).not.toContain("/Users/bob");
    expect(report).toContain("/home/[user]/projects/app");
    expect(report).toContain("/Users/[user]/work/repo");
    // Valid JSON after redaction — session content never enters it.
    expect(() => JSON.parse(report)).not.toThrow();
    // Unknown fields are omitted from the same serializer.
    const unknown = buildDiagnosticsReport({
      connection: {
        endpoint: "http://127.0.0.1:50080",
        status: "connected",
        error: null,
        recovery: { phase: "healthy" },
      },
      session: null,
    });
    expect(unknown).not.toContain("core_version");
  });
});
