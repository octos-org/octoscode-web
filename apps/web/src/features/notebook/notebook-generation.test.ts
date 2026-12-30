import { describe, expect, it } from "vitest";
import type { NotebookNoteRecord } from "@octos-org/octoscode-client/protocol";
import { allocateNoteContext } from "./note-context.ts";
import {
  buildDeepResearchPrompt,
  planNotebookGeneration,
} from "./notebook-generation.ts";
import {
  DEEP_RESEARCH_PRESET,
  SKILL_STUDIO_PRESETS,
  STUDIO_PRESETS,
} from "./studio-presets.ts";

function makeNote(
  id: string,
  title: string,
  content: string,
): NotebookNoteRecord {
  return {
    id,
    session_id: "sess-test",
    title,
    content_markdown: content,
    citations: [],
    created_at: "2026-12-29T00:00:00Z",
    updated_at: "2026-12-29T00:00:00Z",
  };
}

describe("allocateNoteContext fair water-filling budget", () => {
  it("never lets a giant first note starve subsequent shorter notes", () => {
    const giantBody = Array.from(
      { length: 250 },
      (_, idx) =>
        `Paragraph ${idx + 1}: Orbital radiator thermal rejection analysis.`,
    ).join("\n\n");
    const note2Body = "Note 2 key metric: 340 W/m^2 radiator flux at 300 K.";
    const note3Body =
      "Note 3 conclusion: LEO eclipse cycles require 40% battery margin.";
    const note4Body =
      "Note 4 takeaway: Starship launch cost below $200/kg unlocks scale.";

    const allocation = allocateNoteContext(
      [
        {
          id: "n1",
          title: "[Studio: Deep Research] Giant Report",
          markdown: giantBody,
        },
        { id: "n2", title: "Thermal Math", markdown: note2Body },
        { id: "n3", title: "Eclipse Margin", markdown: note3Body },
        { id: "n4", title: "Launch Economics", markdown: note4Body },
      ],
      3_000,
    );

    expect(allocation.title).toBe("Giant Report (+3)");
    expect(allocation.slices).toHaveLength(4);
    expect(allocation.truncatedCount).toBe(1);

    // Notes 2, 3, 4 are short and MUST survive 100% verbatim!
    expect(allocation.slices[1]).toMatchObject({
      title: "Thermal Math",
      content: note2Body,
      truncated: false,
    });
    expect(allocation.slices[2]).toMatchObject({
      title: "Eclipse Margin",
      content: note3Body,
      truncated: false,
    });
    expect(allocation.slices[3]).toMatchObject({
      title: "Launch Economics",
      content: note4Body,
      truncated: false,
    });

    // Note 1 receives the surplus budget cleanly truncated with marker
    expect(allocation.slices[0]!.truncated).toBe(true);
    expect(allocation.slices[0]!.keptChars).toBeGreaterThan(2_000);
    expect(allocation.combinedMarkdown).toContain("## Note 1/4: Giant Report");
    expect(allocation.combinedMarkdown).toContain(
      "## Note 4/4: Launch Economics",
    );
    expect(allocation.combinedMarkdown).toContain(note4Body);
  });

  it("strips duplicate leading markdown headings and preserves valid UTF-16 surrogate pairs", () => {
    const emojiBody = "🚀".repeat(500);
    const allocation = allocateNoteContext(
      [
        {
          title: "Launch Plan",
          markdown: `# Launch Plan\n\n${emojiBody}`,
        },
      ],
      200,
    );

    expect(allocation.slices).toHaveLength(1);
    const kept = allocation.slices[0]!.content;
    expect(kept).not.toContain("# Launch Plan");
    // No lone high surrogate at any code unit boundary
    for (let i = 0; i < kept.length; i += 1) {
      const code = kept.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff) {
        const next = kept.charCodeAt(i + 1);
        expect(next >= 0xdc00 && next <= 0xdfff).toBe(true);
        i += 1;
      }
    }
  });
});

describe("planNotebookGeneration unified entry planner", () => {
  const briefingPreset = STUDIO_PRESETS.find((p) => p.id === "briefing")!;
  const pptxPreset = SKILL_STUDIO_PRESETS.find((p) => p.id === "pptx_deck")!;
  const pdfPreset = SKILL_STUDIO_PRESETS.find((p) => p.id === "pdf_pages")!;

  it("routes StudioTab presets with and without selected notes consistently", () => {
    expect(
      planNotebookGeneration(
        { kind: "studio_preset", preset: DEEP_RESEARCH_PRESET },
        {
          language: "zh",
          currentGroundingMode: "hybrid",
          selectedSourceIds: [],
        },
      ),
    ).toEqual({ kind: "compose_research" });

    expect(
      planNotebookGeneration(
        { kind: "studio_preset", preset: pdfPreset },
        {
          language: "en",
          currentGroundingMode: "hybrid",
          selectedSourceIds: [],
        },
      ),
    ).toEqual({
      kind: "insert_skill_draft",
      skillName: "pdfcraft",
      groundingMode: "hybrid",
    });

    // Strict-sources preset on selected notes with NO active sources must NOT
    // fail closed; it runs in open mode grounded in the allocated notes.
    const notePlan = planNotebookGeneration(
      {
        kind: "studio_preset",
        preset: briefingPreset,
        notes: [
          makeNote("n1", "Finding A", "Key finding A."),
          makeNote("n2", "Finding B", "Key finding B."),
        ],
      },
      {
        language: "zh",
        currentGroundingMode: "strict_sources",
        selectedSourceIds: [],
      },
    );
    expect(notePlan.kind).toBe("submit_chat_turn");
    if (notePlan.kind === "submit_chat_turn") {
      expect(notePlan.groundingMode).toBe("open");
      expect(notePlan.queueOnly).toBe(true);
      expect(notePlan.prompt).toContain("## Note 1/2: Finding A");
      expect(notePlan.prompt).toContain("## Note 2/2: Finding B");
      expect(notePlan.autoSaveNote?.titlePrefix).toBe("[Studio: Briefing Doc]");
    }

    // Skill preset with selected notes attaches the skill directive
    const pptxPlan = planNotebookGeneration(
      {
        kind: "studio_preset",
        preset: pptxPreset,
        notes: [makeNote("n1", "Q4 Metrics", "ARR grew 3x.")],
      },
      {
        language: "en",
        currentGroundingMode: "hybrid",
        selectedSourceIds: ["s1"],
      },
    );
    expect(pptxPlan.kind).toBe("submit_chat_turn");
    if (pptxPlan.kind === "submit_chat_turn") {
      expect(pptxPlan.prompt).toContain("pptx");
      expect(pptxPlan.prompt).toContain("ARR grew 3x.");
      expect(pptxPlan.groundingMode).toBe("hybrid");
    }
  });

  it("plans synthesize_notes, grounded_question, deep_research, and media_handoff uniformly", () => {
    const notes = [
      makeNote("n1", "Report 1", "Body one."),
      makeNote("n2", "Report 2", "Body two."),
    ];

    const synth = planNotebookGeneration(
      { kind: "synthesize_notes", notes },
      {
        language: "en",
        currentGroundingMode: "strict_sources",
        selectedSourceIds: ["s1"],
      },
    );
    expect(synth).toMatchObject({
      kind: "submit_chat_turn",
      groundingMode: "strict_sources",
      queueOnly: true,
      autoSaveNote: {
        titlePrefix: "[Synthesis]",
        fallbackTitle: "Report 1 (+1)",
      },
    });

    const q = planNotebookGeneration(
      { kind: "grounded_question", prompt: "Summarize key risks" },
      {
        language: "en",
        currentGroundingMode: "open",
        selectedSourceIds: ["s1"],
      },
    );
    expect(q).toEqual({
      kind: "submit_chat_turn",
      prompt: "Summarize key risks",
      groundingMode: "strict_sources",
      queueOnly: false,
    });

    const dr = planNotebookGeneration(
      { kind: "deep_research", prompt: "Space data center thermal limits" },
      { language: "en", currentGroundingMode: "open", selectedSourceIds: [] },
    );
    expect(dr).toEqual({
      kind: "submit_chat_turn",
      prompt: buildDeepResearchPrompt("Space data center thermal limits", "en"),
      groundingMode: "hybrid",
      queueOnly: true,
      autoSaveNote: {
        titlePrefix: "[Studio: Deep Research]",
        fallbackTitle: "Deep Research",
      },
    });

    const handoff = planNotebookGeneration(
      { kind: "media_handoff", target: "podcast", notes },
      {
        language: "zh",
        currentGroundingMode: "hybrid",
        selectedSourceIds: [],
        now: () => 42_000,
      },
    );
    expect(handoff.kind).toBe("open_media_studio");
    if (handoff.kind === "open_media_studio") {
      expect(handoff.target).toBe("podcast");
      expect(handoff.seed.title).toBe("Report 1 (+1)");
      expect(handoff.seed.sourceCount).toBe(2);
      expect(handoff.seed.sourceNotes).toHaveLength(2);
      expect(handoff.seed.nonce).toBe(42_000);
    }
  });
});
