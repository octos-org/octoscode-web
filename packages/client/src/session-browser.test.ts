import { describe, expect, it } from "vitest";
import { makeCaps } from "./caps.test-fixture.ts";
import * as b from "./session-browser.ts";

const JPG =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAFA3PEY8MlBGQUZaVVBfeMiCeG5uePWvuZHI////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AP//Z";

describe("session-browser", () => {
  it("gates UPCR capability, sanitizes origins, and rejects unsafe/stale frames", () => {
    const methods = [
      b.SESSION_BROWSER_READ,
      b.SESSION_BROWSER_WATCH,
      b.SESSION_BROWSER_UNWATCH,
    ];
    const features = [b.SESSION_BROWSER_VIEW_FEATURE];
    const caps = makeCaps({ features, methods });
    expect(b.supportsSessionBrowserView(makeCaps())).toBe(false);
    expect(b.supportsSessionBrowserView(caps)).toBe(true);
    const origin = b.sanitizeBrowserOrigin;
    expect(origin("https://a.test/p?q=1#h")).toBe("https://a.test");
    expect(origin("https://u:p@a.test")).toBeNull();
    expect(origin("javascript:alert(1)")).toBeNull();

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
    const ok = b.parseSessionBrowserFrame(raw, "r1", "w1")!;
    expect(ok.origin).toBe("https://a.test");
    expect(b.parseSessionBrowserFrame(raw, "r2", "w1")).toBeNull();
    const svg = { ...raw, mime: "image/svg+xml" };
    expect(b.parseSessionBrowserFrame(svg, "r1", "w1")).toBeNull();
    expect(b.decodeBrowserFrameBytes(ok, 10)).toBeNull();
    expect(b.decodeBrowserFrameBytes(ok, 200)?.byteLength).toBeGreaterThan(0);
    expect(b.compareBrowserFrameOrder(ok, ok)).toBe("older");
    const next = { ...ok, pageGeneration: 3, sequence: 1 };
    expect(b.compareBrowserFrameOrder(next, ok)).toBe("new_generation");
    const bad = { session_ref: "r1", state: "idle", reason: "disabled" };
    expect(b.parseSessionBrowserState(bad, "r1")).toBeNull();
    const end = { watch_id: "w1", session_ref: "r1", reason: "access_revoked" };
    expect(b.parseSessionBrowserWatchEndedEvent(end, "r1", "w1")).toBeTruthy();
    expect(b.classifySessionBrowserRpcError({ code: -32120 })).toBe("denied");
  });
});
