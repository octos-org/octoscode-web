import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { NotebookSourceRecord } from "@octos-org/octoscode-client/protocol";
import { TextPreview } from "./TextPreview.tsx";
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

  it("renders a Preview action when a source maps to a workspace file", () => {
    const html = renderToStaticMarkup(
      <SourceInspector
        source={source}
        notebook={stubNotebook}
        onOpenWorkspaceFile={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain(">Preview<");
    expect(html).toContain(">Close<");
  });
});
