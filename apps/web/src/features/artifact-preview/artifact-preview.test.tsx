import { notebookState, actions } from "../../test-fixtures/notebook.ts";
import * as samples from "../../test-fixtures/documents.ts";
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

const { archive, slide, png, svg, report } = samples;

const noop = () => undefined;
const downloads = {
  path: report.path,
  canDownload: true,
  onDownload: noop,
  onCopyPath: noop,
};

describe("Office previews", () => {
  it("reads the embedded first page and keeps the original as a binary document", async () => {
    const bytes = archive({
      "assets/preview.png": svg,
      "preview.png": png,
    });
    for (const [f, k] of [
      ["report.DesignCraft", "designcraft"],
      ["model.xlsx", "xlsx"],
      ["spec.docx", "docx"],
    ] as const) {
      expect([artifactKind(f), artifactReadsBlob(f)]).toEqual([k, true]);
    }
    const preview = designCraftCover(bytes);
    expect(preview.type).toBe("image/png");
    expect(new Uint8Array(await preview.arrayBuffer())).toEqual(png);
  });

  it("does not use nested or non-PNG data as a cover", () => {
    for (const parts of [
      { "assets/preview.png": png },
      { "assets/preview.png": svg },
      { "preview.png": svg },
    ] as const) {
      const bytes = archive(parts);
      expect(() => designCraftCover(bytes)).toThrow();
    }
  });

  it("preserves multibyte slide text across archive chunks and skips media", () => {
    const bytes = archive({
      [slide]: samples.xml,
      "ppt/media/image1.png": png,
    });
    const parts = readOfficeParts(bytes, (path) => path === slide);
    expect([...parts.keys()]).toEqual([slide]);
    expect(parts.get(slide)).toEqual(samples.xml);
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
    workspace_path: report.path,
    source_url: "javascript:alert(1)",
  };
  const props = {
    source,
    notebook: notebookState(sources, false),
    ...actions,
  };
  const html = render(<SourceInspector {...props} />);
  expect(html).toContain(">Preview<");
  expect(html).toContain(">Close<");
  expect(html).not.toContain("javascript:");
});

describe("HTML sandbox CSS sanitization and panel width clamping", () => {
  it("strips external URLs, @import, and style breakouts while keeping safe CSS and local SVG refs", () => {
    const cleaned = sanitizeSandboxCss(samples.stylesheet);
    for (const unsafe of ["@import", "evil.example", "</style", "<"])
      expect(cleaned).not.toContain(unsafe);
    for (const safe of [
      "--accent: #3f7f00",
      "linear-gradient",
      "url(#stockFill)",
    ])
      expect(cleaned).toContain(safe);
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
  ["xlsx", "model.xlsx", "XLSX"],
  ["docx", "spec.docx", "DOCX"],
] as const)(
  "offers the correct full-screen controls for %s",
  (kind, name, badge) => {
    const markdown = kind === "markdown";
    const props = {
      kind,
      name,
      badge,
      onClose: noop,
      ...(markdown ? downloads : {}),
    };
    const html = render(
      <DocumentFullscreenModal {...props}>Body</DocumentFullscreenModal>,
    );
    expect(html).toContain('data-document-fullscreen="' + kind + '"');
    expect(html).toContain("Exit full screen");
    for (const control of [
      "data-document-width-toggle",
      "Full width",
      "Copy path",
      "Download",
    ])
      expect(html.includes(control)).toBe(markdown);
  },
);
