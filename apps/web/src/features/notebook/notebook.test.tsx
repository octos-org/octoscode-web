import { notebookState } from "../../test-fixtures/notebook.ts";
import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ComponentProps, ComponentPropsWithoutRef } from "react";
import {
  board,
  citation,
  citations,
  sources,
} from "../../../../../test-fixtures/notebook.ts";
import { CitationChip } from "./CitationChip.tsx";
import { CitationStrip } from "./CitationStrip.tsx";
import { decorateCitationChildren } from "./citation-text.tsx";
import { GroundingBar } from "./GroundingBar.tsx";
import { NotebookGuide } from "./NotebookGuide.tsx";
import { SensitivityBadge, highestSensitivity } from "./SensitivityBadge.tsx";
import { STUDIO_PRESETS } from "./studio-presets.ts";
const noop = () => undefined;
const CustomCode = (props: ComponentPropsWithoutRef<"code">) => (
  <code {...props} />
);

function bar(props: Partial<ComponentProps<typeof GroundingBar>>) {
  const notebook = notebookState();
  const count = (props.sources ?? notebook.sources).length;
  const defaults = {
    mode: notebook.groundingMode,
    sources: notebook.sources,
    selectedCount: count,
    totalCount: count,
    noteCount: 0,
    onModeChange: noop,
    onOpenSources: noop,
    onOpenNotes: noop,
  };
  return render(<GroundingBar {...defaults} {...props} />);
}

function guide(items: typeof sources) {
  const actions = {
    onAskQuestion: noop,
    onGeneratePreset: noop,
    onOpenSources: noop,
  };
  return render(
    <NotebookGuide
      notebook={notebookState(items)}
      language="en"
      {...actions}
    />,
  );
}

describe("Enterprise NotebookLM UI components", () => {
  it("recursively decorates citations inside formatted prose, handles ranges & CJK brackets, and preserves unknown indices", () => {
    const decorated = decorateCitationChildren(
      [
        "Plain ",
        <strong key="b">bold [1, 99]</strong>,
        " and CJK 【2】 plus ",
        <code key="c">arr[1]</code>,
        <CustomCode key="cc" className="language-bash">
          {"unzip -p a.pptx | grep [1]"}
        </CustomCode>,
      ],
      citations,
    );
    const html = render(<p>{decorated}</p>);
    expect(html).toContain('aria-label="Open citation 1: Q3-Board-Pack.pdf"');
    expect(html).toContain('aria-label="Open citation 2: Security-Policy.md"');
    expect(html).toContain("[99]");
    expect(html).toContain("<code>arr[1]</code>");
    expect(html).toContain("unzip -p a.pptx | grep [1]");
    expect(html).not.toContain("[object Object]");
  });

  it("renders accessible semantic CitationStrip (ul/li/button) and CitationChip", () => {
    const chip = render(<CitationChip citation={citation} />);
    expect(chip).toContain(">1</button>");
    const list = render(<CitationStrip citations={citations} />);
    for (const item of ["<ul", "<li", board.title, "p. 2", "Line 12"])
      expect(list).toContain(item);
  });

  it("renders GroundingBar with sensitivity posture, 0-source warning, and egress guardrail", () => {
    const emptyStrict = bar({ sources: [] });
    expect(emptyStrict).toContain("No active sources");
    expect(emptyStrict).toContain("Add sources");

    const egressHtml = bar({
      mode: "hybrid",
      noteCount: 1,
      modelLocality: "cloud",
      modelProviderLabel: "OpenRouter",
      onOpenStudio: noop,
      onDeselectSensitive: noop,
    });
    expect(egressHtml).toContain("Confidential");
    expect(egressHtml).toContain("Cloud route: OpenRouter");
    expect(egressHtml).toContain("Switch to Sources only");
    expect(egressHtml).toContain("Deselect sensitive sources");

    const skillConflictHtml = bar({
      selectedSkills: ["pptx"],
      onRemoveSkills: noop,
      readOnlyPermission: true,
    });
    expect(skillConflictHtml).toContain("pptx cannot load");
    expect(skillConflictHtml).toContain("Remove skills");
    expect(skillConflictHtml).toContain("Switch to Sources + tools");
    expect(skillConflictHtml).toContain(
      "Read-only permission disables writing files",
    );
  });

  it("computes highest sensitivity and renders NotebookGuide empty & populated states", () => {
    expect(highestSensitivity(sources)).toBe("Confidential");
    const badgeHtml = render(<SensitivityBadge label="Restricted" />);
    expect(badgeHtml).toContain("Restricted");

    const emptyGuide = guide([]);
    expect(emptyGuide).toContain("Add sources to ground this notebook");
    expect(emptyGuide).toContain("Upload sources");

    const populatedGuide = guide(sources);
    expect(populatedGuide).toContain("Quick Studio");
    expect(populatedGuide).toContain("Briefing Doc");
    expect(populatedGuide).toContain("2 of 2 sources active");
    expect(STUDIO_PRESETS.length).toBe(6);
  });
});
