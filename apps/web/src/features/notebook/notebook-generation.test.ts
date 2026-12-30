import { expect, it } from "vitest";
import { note } from "../../../../../test-fixtures/notebook.ts";
import { allocateNoteContext } from "./note-context.ts";
import {
  planNotebookGeneration as plan,
  buildDeepResearchPrompt,
} from "./notebook-generation.ts";
import {
  DEEP_RESEARCH_PRESET,
  SKILL_STUDIO_PRESETS,
  STUDIO_PRESETS,
} from "./studio-presets.ts";

it("shares the context budget across notes of uneven length", () => {
  const giant = {
    id: "n1",
    title: "[Studio: Deep Research] Giant Report",
    markdown: "Orbital radiator thermal rejection analysis.\n\n".repeat(250),
  };
  const short = [
    {
      id: "n2",
      title: "Thermal Math",
      markdown: "340 W/m^2 radiator flux at 300 K.",
    },
    {
      id: "n3",
      title: "Eclipse Margin",
      markdown: "LEO eclipse cycles require 40% battery margin.",
    },
    {
      id: "n4",
      title: "Launch Economics",
      markdown: "Starship launch cost below $200/kg unlocks scale.",
    },
  ];
  const { title, slices, truncatedCount, combinedMarkdown } =
    allocateNoteContext([giant, ...short], 3000);
  expect(title).toBe("Giant Report (+3)");
  expect(truncatedCount).toBe(1);
  expect(slices).toHaveLength(4);
  // The shorter notes must survive verbatim.
  for (const [index, { title, markdown }] of short.entries()) {
    expect(slices[index + 1]).toMatchObject({
      title,
      content: markdown,
      truncated: false,
    });
    expect(combinedMarkdown).toContain(
      "## Note " + (index + 2) + "/4: " + title,
    );
    expect(combinedMarkdown).toContain(markdown);
  }
  // The longest note gets the remaining budget, with a truncation marker.
  expect(slices[0]!.truncated).toBe(true);
  expect(slices[0]!.keptChars).toBeGreaterThan(2000);
  expect(combinedMarkdown).toContain("## Note 1/4: Giant Report");
});

it("drops a duplicate heading and never splits a surrogate pair", () => {
  const markdown = "# Launch Plan\n\n" + "🚀".repeat(500);
  const { slices } = allocateNoteContext(
    [{ title: "Launch Plan", markdown }],
    200,
  );
  expect(slices).toHaveLength(1);
  const text = slices[0]!.content;
  expect(text).not.toContain("# Launch Plan");
  // The Unicode flag matches lone surrogates but leaves complete pairs intact.
  expect(text).not.toMatch(/[\uD800-\uDFFF]/u);
});

const hybrid = {
  language: "en",
  currentGroundingMode: "hybrid",
  selectedSourceIds: [],
} as const;
const strict = {
  ...hybrid,
  language: "zh",
  currentGroundingMode: "strict_sources",
} as const;
const selectedSourceIds = ["s1"];
const notes = [
  note,
  { ...note, id: "n2", title: "Finding B", content_markdown: "Key finding B." },
];
const kind = "studio_preset";
const submit = { kind: "submit_chat_turn", queueOnly: true };

it("opens research or inserts a PDF skill draft without selected notes", () => {
  expect(
    plan({ kind, preset: DEEP_RESEARCH_PRESET }, { ...hybrid, language: "zh" }),
  ).toEqual({ kind: "compose_research" });
  const preset = SKILL_STUDIO_PRESETS.find((p) => p.id === "pdf_pages")!;
  expect(plan({ kind, preset }, hybrid)).toEqual({
    kind: "insert_skill_draft",
    skillName: "pdfcraft",
    groundingMode: "hybrid",
  });
});

it("grounds a briefing in notes alone and attaches the slide skill when sources are active", () => {
  // A strict preset with notes but no active sources must run in open mode.
  const preset = STUDIO_PRESETS.find((p) => p.id === "briefing")!;
  const briefing = plan({ kind, preset, notes }, strict);
  expect(briefing).toMatchObject({
    ...submit,
    groundingMode: "open",
    autoSaveNote: { titlePrefix: "[Studio: Briefing Doc]" },
  });
  if (briefing.kind === "submit_chat_turn") {
    expect(briefing.prompt).toContain("## Note 1/2: Takeaway");
    expect(briefing.prompt).toContain("## Note 2/2: Finding B");
  }

  // Selected notes and the skill directive travel together.
  const deck = SKILL_STUDIO_PRESETS.find((p) => p.id === "pptx_deck")!;
  const pptx = plan(
    { kind, preset: deck, notes: [note] },
    { ...hybrid, selectedSourceIds },
  );
  expect(pptx).toMatchObject({
    kind: "submit_chat_turn",
    groundingMode: "hybrid",
  });
  if (pptx.kind === "submit_chat_turn") {
    expect(pptx.prompt).toContain("pptx");
    expect(pptx.prompt).toContain(note.content_markdown);
  }
});

it("keeps synthesis, questions, research and media handoff distinct", () => {
  const active = { ...strict, language: "en", selectedSourceIds } as const;
  const open = { ...hybrid, currentGroundingMode: "open" } as const;
  const fallbackTitle = "Takeaway (+1)";
  expect(plan({ kind: "synthesize_notes", notes }, active)).toMatchObject({
    ...submit,
    groundingMode: "strict_sources",
    autoSaveNote: { titlePrefix: "[Synthesis]", fallbackTitle },
  });
  const prompt = "Space data center thermal limits";
  const question = plan(
    { kind: "grounded_question", prompt },
    { ...open, selectedSourceIds },
  );
  expect(question).toEqual({
    ...submit,
    prompt,
    groundingMode: "strict_sources",
    queueOnly: false,
  });
  expect(plan({ kind: "deep_research", prompt }, open)).toEqual({
    ...submit,
    groundingMode: "hybrid",
    prompt: buildDeepResearchPrompt(prompt, "en"),
    autoSaveNote: {
      titlePrefix: "[Studio: Deep Research]",
      fallbackTitle: "Deep Research",
    },
  });
  const handoff = plan(
    { kind: "media_handoff", target: "podcast", notes },
    { ...hybrid, language: "zh", now: () => 42000 },
  );
  expect(handoff).toMatchObject({
    kind: "open_media_studio",
    target: "podcast",
    seed: { title: fallbackTitle, sourceCount: 2, nonce: 42000 },
  });
  if (handoff.kind === "open_media_studio")
    expect(handoff.seed.sourceNotes).toHaveLength(2);
});
