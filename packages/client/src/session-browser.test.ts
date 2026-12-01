import { describe, expect, it } from "vitest";
import { makeCaps } from "./caps.test-fixture.ts";
import * as b from "./session-browser.ts";

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("session-browser", () => {
  it("gates capability, sanitizes origins, and rejects unsafe/stale frames", () => {
    const methods = [
      b.SESSION_BROWSER_STATUS,
      b.SESSION_BROWSER_ATTACH,
      b.SESSION_BROWSER_DETACH,
    ];
    const full = makeCaps({
      features: [b.SESSION_BROWSER_VIEW_FEATURE],
      methods,
    });
    expect(b.supportsSessionBrowserView(makeCaps())).toBe(false);
    expect(b.supportsSessionBrowserView(full)).toBe(true);
    expect(b.sanitizeBrowserOrigin("https://a.test/p?q=1#h")).toBe(
      "https://a.test",
    );
    expect(b.sanitizeBrowserOrigin("https://u:p@a.test")).toBeNull();
    expect(b.sanitizeBrowserOrigin("javascript:alert(1)")).toBeNull();

    const raw = {
      session_id: "s1",
      viewer_id: "v1",
      browser_generation: 1,
      page_generation: 2,
      sequence: 5,
      viewport: { width: 1280, height: 720 },
      captured_at: "2026-12-01T08:00:00Z",
      origin: "https://a.test/secret?k=1",
      mime_type: "image/png",
      data_base64: PNG,
    };
    const ok = b.parseSessionBrowserFrame(raw, "s1", "v1")!;
    expect(ok.origin).toBe("https://a.test");
    expect(b.parseSessionBrowserFrame(raw, "s2", "v1")).toBeNull();
    const svg = { ...raw, mime_type: "image/svg+xml" };
    expect(b.parseSessionBrowserFrame(svg, "s1", "v1")).toBeNull();
    expect(b.decodeBrowserFrameBytes(ok, 10)).toBeNull();
    expect(b.decodeBrowserFrameBytes(ok, 200)?.byteLength).toBeGreaterThan(0);
    expect(b.compareBrowserFrameOrder(ok, ok)).toBe("older");
    const next = { ...ok, pageGeneration: 3, sequence: 1 };
    expect(b.compareBrowserFrameOrder(next, ok)).toBe("new_generation");
    const bad = { session_id: "s1", state: "unauthorized", authorized: true };
    expect(b.parseSessionBrowserStatus(bad, "s1")).toBeNull();
  });
});
