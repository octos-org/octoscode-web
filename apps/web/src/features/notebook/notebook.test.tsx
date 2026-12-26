import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CitationRef } from "@octos-org/octoscode-client/protocol";
import { CitationChip } from "./CitationChip.tsx";
import { CitationStrip } from "./CitationStrip.tsx";
import { decorateCitationChildren } from "./citation-text.tsx";
import { GroundingBar } from "./GroundingBar.tsx";

const SAMPLE_CITATION: CitationRef = {
  index: 1,
  source_id: "src_1",
  source_title: "Q3-Board-Pack.pdf",
  chunk_id: "chk_1",
  page: 2,
  quote: "Enterprise ARR reached $48.5M in Q3 2026.",
};

describe("Notebook UI components", () => {
  it("renders inline citation chips with verbatim quote tooltips", () => {
    const decorated = decorateCitationChildren(
      "ARR reached $48.5M [1] in Q3.",
      [SAMPLE_CITATION],
    );
    const html = renderToStaticMarkup(<p>{decorated}</p>);
    expect(html).toContain('aria-label="Open citation 1: Q3-Board-Pack.pdf"');
    expect(html).toContain("Enterprise ARR reached $48.5M in Q3 2026.");
    expect(html).toContain("p. 2");
  });

  it("renders CitationChip and CitationStrip", () => {
    const chipHtml = renderToStaticMarkup(
      <CitationChip citation={SAMPLE_CITATION} />,
    );
    expect(chipHtml).toContain(">1</button>");
    const stripHtml = renderToStaticMarkup(
      <CitationStrip citations={[SAMPLE_CITATION]} />,
    );
    expect(stripHtml).toContain("Q3-Board-Pack.pdf");
    expect(stripHtml).toContain("p. 2");
  });

  it("renders GroundingBar with strict mode pressed and live counts", () => {
    const html = renderToStaticMarkup(
      <GroundingBar
        mode="strict_sources"
        selectedCount={2}
        totalCount={3}
        noteCount={1}
        onModeChange={() => undefined}
        onOpenSources={() => undefined}
        onOpenNotes={() => undefined}
      />,
    );
    expect(html).toContain('aria-pressed="true">Sources only</button>');
    expect(html).toContain("2 of 3 sources active");
    expect(html).toContain("Notes (1)");
  });
});
