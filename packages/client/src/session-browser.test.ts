import { describe, expect, it } from "vitest";
import { makeCaps } from "./caps.test-fixture.ts";
import * as b from "./session-browser.ts";
const JPG =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAFA3PEY8MlBGQUZaVVBfeMiCeG5uePWvuZHI////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AP//Z";
describe("session-browser", () => {
  it("gates UPCR capability, sanitizes origins, and rejects unsafe/stale frames", () => {
    const caps = makeCaps({
      features: [b.SESSION_BROWSER_VIEW_FEATURE],
      methods: [
        b.SESSION_BROWSER_READ,
        b.SESSION_BROWSER_WATCH,
        b.SESSION_BROWSER_UNWATCH,
      ],
    });
    expect(b.supportsSessionBrowserView(makeCaps())).toBe(false);
    expect(b.supportsSessionBrowserView(caps)).toBe(true);
    const o = b.sanitizeBrowserOrigin;
    expect(o("https://a.test/p?q=1#h")).toBe("https://a.test");
    expect(o("https://u:p@a.test") ?? o("javascript:alert(1)")).toBeNull();
    const raw = {
      watch_id: "w1",
      session_ref: "r1",
      browser_generation: 1,
      page_generation: 2,
      sequence: 5,
      viewport: { width: 1280, height: 720 },
      captured_at: "2026-12-01T08:00:00Z",
      origin: "https://a.test/secret?k=1",
      mime: "image/jpeg",
      data_base64: JPG,
    };
    const p = b.parseSessionBrowserFrame;
    const d = b.decodeBrowserFrameBytes;
    const ok = p(raw, "r1", "w1")!;
    const svg = { ...raw, mime: "image/svg+xml" };
    const bad = { session_ref: "r1", state: "idle", reason: "disabled" };
    const end = { watch_id: "w1", session_ref: "r1", reason: "access_revoked" };
    const next = { ...ok, pageGeneration: 3, sequence: 1 };
    const e = (kind: string) => ({ code: -32171, data: { kind } });
    const errs = [{ code: -32120 }, e("disabled"), e("browser_viewer_limit")];
    expect(ok.origin).toBe("https://a.test");
    expect(p(raw, "r2", "w1") ?? p(svg, "r1", "w1")).toBeNull();
    expect(d(ok, 10) ?? b.parseSessionBrowserState(bad, "r1")).toBeNull();
    expect(d(ok, 200)?.byteLength).toBeGreaterThan(0);
    expect(b.compareBrowserFrameOrder(ok, ok)).toBe("older");
    expect(b.compareBrowserFrameOrder(next, ok)).toBe("new_generation");
    expect(b.parseSessionBrowserWatchEndedEvent(end, "r1", "w1")).toBeTruthy();
    expect(errs.map(b.classifySessionBrowserRpcError)).toEqual([
      "denied",
      "unavailable",
      "viewer_limit",
    ]);
    const r = b.readSessionBrowserUnavailableReason;
    expect(r(e("executable_missing"))).toBe("executable_missing");
  });
});
