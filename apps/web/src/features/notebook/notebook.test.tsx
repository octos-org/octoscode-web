import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type {
  CitationRef,
  NotebookSourceRecord,
} from "@octos-org/octospace-client/protocol";
import { CitationChip } from "./CitationChip.tsx";
import { CitationStrip } from "./CitationStrip.tsx";
import { decorateCitationChildren } from "./citation-text.tsx";
import { GroundingBar } from "./GroundingBar.tsx";
import { NotebookGuide } from "./NotebookGuide.tsx";
import { SensitivityBadge, highestSensitivity } from "./SensitivityBadge.tsx";
import { STUDIO_PRESETS } from "./studio-presets.ts";
import {
  resolveSessionGroundingMode,
  type NotebookController,
} from "./use-notebook.ts";

const SAMPLE_CITATION_1: CitationRef = {
  index: 1,
  source_id: "src_1",
  source_title: "Q3-Board-Pack.pdf",
  chunk_id: "chk_1",
  page: 2,
  quote: "Enterprise ARR reached $48.5M in Q3 2026.",
};

const SAMPLE_CITATION_2: CitationRef = {
  index: 2,
  source_id: "src_2",
  source_title: "Security-Policy.md",
  chunk_id: "chk_2",
  line_start: 12,
  line_end: 18,
  quote: "All confidential sources must remain on local OASP inference.",
};

const SAMPLE_SOURCES: NotebookSourceRecord[] = [
  {
    id: "src_1",
    session_id: "ses_1",
    title: "Q3-Board-Pack.pdf",
    kind: "upload",
    status: "ready",
    selected: true,
    sensitivity_label: "Confidential",
    page_count: 8,
    chunk_count: 10,
    word_count: 2400,
    created_at: "2026-12-25T00:00:00Z",
    updated_at: "2026-12-25T00:00:00Z",
  },
  {
    id: "src_2",
    session_id: "ses_1",
    title: "Security-Policy.md",
    kind: "workspace_file",
    status: "ready",
    selected: true,
    sensitivity_label: "Internal",
    chunk_count: 4,
    word_count: 600,
    created_at: "2026-12-25T00:00:00Z",
    updated_at: "2026-12-25T00:00:00Z",
  },
];

function mockController(
  overrides: Partial<NotebookController> = {},
): NotebookController {
  return {
    available: true,
    active: true,
    canWrite: true,
    loading: false,
    busy: false,
    uploadStatus: null,
    error: null,
    dismissError: () => undefined,
    scannedPdfPending: null,
    dismissScannedPdf: () => undefined,
    runOcrForScannedPdf: async () => undefined,
    sources: [],
    notes: [],
    selectedSourceIds: [],
    groundingMode: "strict_sources",
    composingResearch: false,
    setGroundingMode: () => undefined,
    activateNotebook: () => undefined,
    deactivateNotebook: () => undefined,
    turnSelection: null,
    searchQuery: "",
    searchScope: "all",
    setSearchScope: () => undefined,
    searchHits: [],
    searchSubmitted: false,
    searching: false,
    runSearch: async () => undefined,
    clearSearch: () => undefined,
    activeCitation: null,
    activeCitationList: [],
    openCitation: () => undefined,
    stepCitation: () => undefined,
    clearCitation: () => undefined,
    inspectedSourceId: null,
    inspectSource: () => undefined,
    sourceComposerIntent: null,
    requestSourceComposer: () => undefined,
    clearSourceComposerIntent: () => undefined,
    readSourceChunks: async () => null,
    addFiles: async () => undefined,
    addTextSource: async () => undefined,
    addUrlSource: async () => undefined,
    addWorkspaceFile: async () => undefined,
    updateSource: async () => undefined,
    toggleSource: async () => undefined,
    selectAllSources: async () => undefined,
    deselectSensitiveSources: async () => undefined,
    removeSource: async () => undefined,
    saveNote: async () => null,
    deleteNote: async () => undefined,
    promoteNote: async () => undefined,
    pinnedEntryIds: new Set(),
    mediaProxy: async () => null,
    refresh: async () => undefined,
    ...overrides,
  };
}

describe("Enterprise NotebookLM UI components", () => {
  it("recursively decorates citations inside formatted prose, handles ranges & CJK brackets, and preserves unknown indices", () => {
    const CustomCode = ({
      children,
      className,
    }: {
      children?: string;
      className?: string;
    }) => <code className={className}>{String(children)}</code>;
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
      [SAMPLE_CITATION_1, SAMPLE_CITATION_2],
    );
    const html = renderToStaticMarkup(<p>{decorated}</p>);
    expect(html).toContain('aria-label="Open citation 1: Q3-Board-Pack.pdf"');
    expect(html).toContain('aria-label="Open citation 2: Security-Policy.md"');
    expect(html).toContain("[99]");
    expect(html).toContain("<code>arr[1]</code>");
    expect(html).toContain("unzip -p a.pptx | grep [1]");
    expect(html).not.toContain("[object Object]");
  });

  it("renders accessible semantic CitationStrip (ul/li/button) and CitationChip", () => {
    const chipHtml = renderToStaticMarkup(
      <CitationChip citation={SAMPLE_CITATION_1} />,
    );
    expect(chipHtml).toContain(">1</button>");
    const stripHtml = renderToStaticMarkup(
      <CitationStrip citations={[SAMPLE_CITATION_1, SAMPLE_CITATION_2]} />,
    );
    expect(stripHtml).toContain("<ul");
    expect(stripHtml).toContain("<li");
    expect(stripHtml).toContain("Q3-Board-Pack.pdf");
    expect(stripHtml).toContain("p. 2");
    expect(stripHtml).toContain("Line 12");
  });

  it("renders GroundingBar with sensitivity posture, 0-source warning, and egress guardrail", () => {
    const emptyStrict = renderToStaticMarkup(
      <GroundingBar
        mode="strict_sources"
        sources={[]}
        selectedCount={0}
        totalCount={0}
        noteCount={0}
        onModeChange={() => undefined}
        onOpenSources={() => undefined}
        onOpenNotes={() => undefined}
      />,
    );
    expect(emptyStrict).toContain("No active sources");
    expect(emptyStrict).toContain("Add sources");

    const egressHtml = renderToStaticMarkup(
      <GroundingBar
        mode="hybrid"
        sources={SAMPLE_SOURCES}
        selectedCount={2}
        totalCount={2}
        noteCount={1}
        modelLocality="cloud"
        modelProviderLabel="OpenRouter"
        onModeChange={() => undefined}
        onOpenSources={() => undefined}
        onOpenNotes={() => undefined}
        onOpenStudio={() => undefined}
        onDeselectSensitive={() => undefined}
      />,
    );
    expect(egressHtml).toContain("Confidential");
    expect(egressHtml).toContain("Cloud route: OpenRouter");
    expect(egressHtml).toContain("Switch to Sources only");
    expect(egressHtml).toContain("Deselect sensitive sources");

    const skillConflictHtml = renderToStaticMarkup(
      <GroundingBar
        mode="strict_sources"
        sources={SAMPLE_SOURCES}
        selectedCount={2}
        totalCount={2}
        noteCount={0}
        selectedSkills={["pptx"]}
        onRemoveSkills={() => undefined}
        readOnlyPermission
        onModeChange={() => undefined}
        onOpenSources={() => undefined}
        onOpenNotes={() => undefined}
      />,
    );
    expect(skillConflictHtml).toContain("pptx cannot load");
    expect(skillConflictHtml).toContain("Remove skills");
    expect(skillConflictHtml).toContain("Switch to Sources + tools");
    expect(skillConflictHtml).toContain(
      "Read-only permission disables writing files",
    );
  });

  it("computes highest sensitivity and renders NotebookGuide empty & populated states", () => {
    expect(highestSensitivity(SAMPLE_SOURCES)).toBe("Confidential");
    const badgeHtml = renderToStaticMarkup(
      <SensitivityBadge label="Restricted" />,
    );
    expect(badgeHtml).toContain("Restricted");

    const emptyGuide = renderToStaticMarkup(
      <NotebookGuide
        notebook={mockController()}
        language="en"
        onAskQuestion={() => undefined}
        onGeneratePreset={() => undefined}
        onOpenSources={() => undefined}
      />,
    );
    expect(emptyGuide).toContain("Add sources to ground this notebook");
    expect(emptyGuide).toContain("Upload sources");

    const populatedGuide = renderToStaticMarkup(
      <NotebookGuide
        notebook={mockController({
          sources: SAMPLE_SOURCES,
          selectedSourceIds: ["src_1", "src_2"],
        })}
        language="en"
        onAskQuestion={() => undefined}
        onGeneratePreset={() => undefined}
        onOpenSources={() => undefined}
      />,
    );
    expect(populatedGuide).toContain("Quick Studio");
    expect(populatedGuide).toContain("Briefing Doc");
    expect(populatedGuide).toContain("2 of 2 sources active");
    expect(STUDIO_PRESETS.length).toBe(6);
  });

  it("defaults notebook and sourced sessions to hybrid rather than strict_sources", () => {
    expect(
      resolveSessionGroundingMode({
        sessionId: "sess-research",
        sessionWorkMode: "code",
        sourceCount: 1,
        inMemoryChoice: null,
      }),
    ).toBe("hybrid");
    expect(
      resolveSessionGroundingMode({
        sessionId: "sess-notebook",
        sessionWorkMode: "notebook",
        sourceCount: 0,
        inMemoryChoice: null,
      }),
    ).toBe("hybrid");
    expect(
      resolveSessionGroundingMode({
        sessionId: "sess-empty",
        sessionWorkMode: "code",
        sourceCount: 0,
        inMemoryChoice: null,
      }),
    ).toBe("open");
    expect(
      resolveSessionGroundingMode({
        sessionId: "sess-research",
        sessionWorkMode: "code",
        sourceCount: 1,
        inMemoryChoice: { sessionId: "sess-research", mode: "strict_sources" },
      }),
    ).toBe("strict_sources");
  });
});
