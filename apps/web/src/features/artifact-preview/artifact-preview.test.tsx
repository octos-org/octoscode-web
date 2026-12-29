import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { NotebookSourceRecord } from "@octos-org/octoscode-client/protocol";
import { TextPreview } from "./TextPreview.tsx";
import { sanitizeSandboxCss } from "./sandbox-markup.ts";
import { sandboxDocument } from "./sandbox-document.ts";
import { clampPanelWidth } from "../side-panel/panel-layout.ts";
import { SourceInspector } from "../notebook/SourceInspector.tsx";
import type { NotebookController } from "../notebook/use-notebook.ts";

describe("TextPreview full-file rendering", () => {
  it("renders up to 500 lines on the first page instead of stopping at 100", () => {
    const lines = Array.from({ length: 320 }, (_, i) => `row-${i + 1}`);
    const html = renderToStaticMarkup(
      <TextPreview text={lines.join("\n")} partial={false} />,
    );
    expect(html).toContain("row-1");
    expect(html).toContain("row-320");
    expect(html).not.toContain("Next page");
  });

  it("offers Show all alongside Next page when a text file exceeds 500 lines", () => {
    const lines = Array.from({ length: 750 }, (_, i) => `line-${i + 1}`);
    const html = renderToStaticMarkup(
      <TextPreview text={lines.join("\n")} partial={false} />,
    );
    expect(html).toContain("line-500");
    expect(html).not.toContain("line-501");
    expect(html).toContain("Next page");
    expect(html).toContain("Show all");
  });
});

describe("SourceInspector full-file preview trigger", () => {
  const source: NotebookSourceRecord = {
    id: "src_report",
    session_id: "ses_1",
    kind: "workspace_file",
    title: "ASML Supply Chain Report",
    workspace_path: "research/asml-supply-chain/report.md",
    status: "ready",
    selected: true,
    chunk_count: 172,
    word_count: 42000,
    created_at: "2026-12-26T00:00:00Z",
    updated_at: "2026-12-26T00:00:00Z",
  };

  const stubNotebook = {
    readSourceChunks: async () => ({ chunks: [], total_chunks: 172 }),
    canWrite: false,
    busy: false,
  } as unknown as NotebookController;

  it("renders a Preview action when a source maps to a workspace file and ignores non-http source URLs", () => {
    const html = renderToStaticMarkup(
      <SourceInspector
        source={{ ...source, source_url: "javascript:alert(1)" }}
        notebook={stubNotebook}
        onOpenWorkspaceFile={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain(">Preview<");
    expect(html).toContain(">Close<");
    expect(html).not.toContain("javascript:");
  });
});

describe("HTML sandbox CSS sanitization and panel width clamping", () => {
  it("strips external URLs, @import, and style breakouts while keeping safe CSS and local SVG refs", () => {
    const raw = `
      @import url("https://evil.example/a.css");
      :root { --accent: #3f7f00; }
      .hero { background: linear-gradient(135deg, #0f1b0d, #1d3316); }
      .leak { background-image: url("https://evil.example/px.png"); }
      .chart path { fill: url(#stockFill); }
      .break { content: "</style><script>alert(1)</script>"; }
      .nested { content: "</st</styleyle><a href='https://breakout.test'>x</a>"; }
    `;
    const cleaned = sanitizeSandboxCss(raw);
    expect(cleaned).not.toContain("@import");
    expect(cleaned).not.toContain("evil.example");
    expect(cleaned).not.toContain("</style");
    expect(cleaned).not.toContain("<");
    expect(cleaned).toContain("--accent: #3f7f00");
    expect(cleaned).toContain("linear-gradient");
    expect(cleaned).toContain("url(#stockFill)");
  });

  it("embeds sanitized styles and tab-panel fallback under strict script-free CSP", () => {
    const doc = sandboxDocument("<section>Hi</section>", ".hero{color:green}");
    expect(doc).toContain("script-src 'none'");
    expect(doc).toContain("style-src 'unsafe-inline'");
    expect(doc).toContain(".hero{color:green}");
    expect(doc).toContain(".tab-panel");
  });

  it("allows wide side-panel resizing while keeping conversation readable", () => {
    expect(clampPanelWidth(820, 1160)).toBe(820);
    expect(clampPanelWidth(1000, 1160)).toBe(880);
    expect(clampPanelWidth(200, 1160)).toBe(300);
  });
});
