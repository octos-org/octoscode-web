import { strToU8, zipSync } from "fflate";
import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { sources } from "../../../../../test-fixtures/notebook.ts";
import { TextPreview } from "./TextPreview.tsx";
import { ArtifactPreview } from "./ArtifactPreview.tsx";
import { DocumentFullscreenModal } from "./DocumentFullscreenModal.tsx";
import { designCraftCover } from "./DesignCraftPreview.tsx";
import { artifactKind, artifactReadsBlob } from "./artifact-kind.ts";
import { readOfficeParts } from "./office-parts.ts";
import { sanitizeSandboxCss } from "./sandbox-markup.ts";
import { sandboxDocument } from "./sandbox-document.ts";
import { clampPanelWidth } from "../side-panel/panel-layout.ts";
import { SourceInspector } from "../notebook/SourceInspector.tsx";

const noop = () => undefined;

describe("Office previews", () => {
  it("reads the embedded first page and keeps the original as a binary document", async () => {
    const png = Uint8Array.from(
      atob(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      ),
      (c) => c.charCodeAt(0),
    );
    const bytes = zipSync({
      "assets/preview.png": strToU8("an unrelated linked image"),
      "preview.png": png,
    });
    expect(artifactKind("report.DesignCraft")).toBe("designcraft");
    expect(artifactReadsBlob("report.designcraft")).toBe(true);
    const preview = designCraftCover(bytes);
    expect(preview.type).toBe("image/png");
    expect(new Uint8Array(await preview.arrayBuffer())).toEqual(png);
  });

  it("does not use nested or non-PNG data as a cover", () => {
    for (const path of ["assets/preview.png", "preview.png"]) {
      const bytes = zipSync({
        [path]: strToU8("<svg xmlns='http://www.w3.org/2000/svg'/>"),
      });
      expect(() => designCraftCover(bytes)).toThrow();
    }
  });

  it("preserves multibyte slide text across archive chunks and skips media", () => {
    const xml = strToU8("海岬".repeat(3000));
    const slide = "ppt/slides/slide1.xml";
    const bytes = zipSync(
      { [slide]: xml, "ppt/media/image1.png": new Uint8Array(513) },
      { level: 0 },
    );
    const parts = readOfficeParts(bytes, (path) => path === slide);
    expect([...parts.keys()]).toEqual([slide]);
    expect(parts.get(slide)).toEqual(xml);
  });
});

it("paginates full text after 500 lines and lets users expand longer files", () => {
  const preview = (length: number) => {
    const rows = Array.from({ length }, (_, i) => "line-" + (i + 1));
    return render(<TextPreview text={rows.join("\n")} partial={false} />);
  };
  const short = preview(320);
  expect(short).toContain("line-1");
  expect(short).toContain("line-320");
  expect(short).not.toContain("Next page");
  const long = preview(750);
  expect(long).toContain("line-500");
  expect(long).not.toContain("line-501");
  expect(long).toContain("Next page");
  expect(long).toContain("Show all");
});

it("can preview a workspace source without linking a non-HTTP URL", () => {
  const source = {
    ...sources[1]!,
    workspace_path: "research/report.md",
    source_url: "javascript:alert(1)",
  };
  const notebook = {
    canWrite: false,
    busy: false,
    readSourceChunks: async () => null,
    updateSource: async () => undefined,
    removeSource: async () => undefined,
  };
  const html = render(
    <SourceInspector
      source={source}
      notebook={notebook}
      onOpenWorkspaceFile={noop}
      onClose={noop}
    />,
  );
  expect(html).toContain(">Preview<");
  expect(html).toContain(">Close<");
  expect(html).not.toContain("javascript:");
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

const report = {
  name: "report.md",
  path: "research/report.md",
  text: "# Title\n\n| A | B |\n| - | - |\n| 1 | 2 |",
};

it("offers full-screen reading in standalone and embedded Markdown only for supported files", () => {
  const action = "data-artifact-fullscreen-trigger";
  const html = render(<ArtifactPreview {...report} />);
  expect(html).toContain(action);
  expect(html).toContain("Full screen");
  expect(html).toContain('aria-label="View report.md full screen"');
  expect(render(<ArtifactPreview {...report} embedded />)).toContain(action);
  expect(render(<ArtifactPreview name="archive.bin" />)).not.toContain(action);
});

it.each([
  ["markdown", report.name, "MD"],
  ["pdf", "paper.pdf", "PDF"],
  ["html", "dashboard.html", "HTML"],
] as const)(
  "offers the correct full-screen controls for %s",
  (kind, name, badge) => {
    const actions =
      kind === "markdown"
        ? {
            path: report.path,
            canDownload: true,
            onDownload: noop,
            onCopyPath: noop,
          }
        : {};
    const html = render(
      <DocumentFullscreenModal
        kind={kind}
        name={name}
        badge={badge}
        onClose={noop}
        {...actions}
      >
        <p>Body</p>
      </DocumentFullscreenModal>,
    );
    expect(html).toContain('data-document-fullscreen="' + kind + '"');
    expect(html).toContain("Exit full screen");
    expect(html.includes("data-document-width-toggle")).toBe(
      kind === "markdown",
    );
    if (kind === "markdown") {
      expect(html).toContain("Full width");
      expect(html).toContain("Copy path");
      expect(html).toContain("Download");
    }
  },
);
