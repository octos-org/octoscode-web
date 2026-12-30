import type {
  GroundingMode,
  NotebookNoteRecord,
} from "@octos-org/octospace-client/protocol";
import { setDraftSkill } from "../skills/draft.ts";
import {
  NOTEBOOK_SYNTHESIS_CHAR_BUDGET,
  STUDIO_NOTE_CONTEXT_CHAR_BUDGET,
  allocateNoteContext,
  type NoteContextInput,
} from "./note-context.ts";
import { DEEP_RESEARCH_PRESET, type StudioPreset } from "./studio-presets.ts";

export interface MediaStudioSeed {
  title?: string | undefined;
  script?: string | undefined;
  prompt?: string | undefined;
  sourceNotes?: readonly NoteContextInput[] | undefined;
  sourceMarkdown?: string | undefined;
  sourceCount?: number | undefined;
  autoGenerate?: boolean | undefined;
  nonce: number;
}

export type NotebookGenerationAction =
  | {
      kind: "studio_preset";
      preset: StudioPreset;
      notes?: readonly NotebookNoteRecord[] | undefined;
    }
  | {
      kind: "synthesize_notes";
      notes: readonly NotebookNoteRecord[];
    }
  | {
      kind: "grounded_question";
      prompt: string;
      groundingMode?: GroundingMode | undefined;
    }
  | {
      kind: "deep_research";
      prompt: string;
    }
  | {
      kind: "media_handoff";
      target: "podcast" | "video";
      notes?: readonly NotebookNoteRecord[] | undefined;
      seed?: Omit<MediaStudioSeed, "nonce"> | undefined;
    };

export type NotebookGenerationPlan =
  | { kind: "noop" }
  | { kind: "compose_research" }
  | {
      kind: "insert_skill_draft";
      skillName: string;
      groundingMode: GroundingMode;
    }
  | {
      kind: "submit_chat_turn";
      prompt: string;
      groundingMode: GroundingMode;
      queueOnly: boolean;
      autoSaveNote?: {
        titlePrefix: string;
        fallbackTitle: string;
      };
    }
  | {
      kind: "open_media_studio";
      target: "podcast" | "video";
      seed: MediaStudioSeed;
    };

export interface NotebookGenerationPlannerContext {
  language: "en" | "zh";
  currentGroundingMode: GroundingMode;
  selectedSourceIds: readonly string[];
  now?: () => number;
}

function toNoteContextInputs(
  notes: readonly NotebookNoteRecord[],
): NoteContextInput[] {
  return notes.map((note) => ({
    id: note.id,
    title: note.title,
    markdown: note.content_markdown,
  }));
}

export function buildDeepResearchPrompt(
  prompt: string,
  language: "en" | "zh",
): string {
  return setDraftSkill(prompt, DEEP_RESEARCH_PRESET.skillName, language, true);
}

/**
 * Single pure planner for EVERY Notebook generation entry point:
 * Studio presets, Notes-backed Studio presets, Note synthesis, NotebookGuide
 * grounded questions, Deep Research composer turns, and Podcast/Video Studio
 * media handoffs.
 */
export function planNotebookGeneration(
  action: NotebookGenerationAction,
  ctx: NotebookGenerationPlannerContext,
): NotebookGenerationPlan {
  const zh = ctx.language === "zh";
  const now = ctx.now ?? Date.now;

  if (action.kind === "media_handoff") {
    if (action.notes && action.notes.length > 0) {
      const inputs = toNoteContextInputs(action.notes);
      const allocated = allocateNoteContext(
        inputs,
        STUDIO_NOTE_CONTEXT_CHAR_BUDGET,
        zh ? "笔记" : "Notes",
      );
      return {
        kind: "open_media_studio",
        target: action.target,
        seed: {
          title: allocated.title,
          sourceNotes: inputs,
          sourceMarkdown: allocated.combinedMarkdown,
          sourceCount: inputs.length,
          nonce: now(),
        },
      };
    }
    const rawSeed = action.seed;
    if (rawSeed?.sourceMarkdown && !rawSeed.sourceNotes) {
      const single: NoteContextInput[] = [
        {
          title: rawSeed.title || (zh ? "笔记" : "Note"),
          markdown: rawSeed.sourceMarkdown,
        },
      ];
      const allocated = allocateNoteContext(
        single,
        STUDIO_NOTE_CONTEXT_CHAR_BUDGET,
        zh ? "笔记" : "Note",
      );
      return {
        kind: "open_media_studio",
        target: action.target,
        seed: {
          ...rawSeed,
          title: rawSeed.title || allocated.title,
          sourceNotes: single,
          sourceMarkdown: allocated.combinedMarkdown,
          sourceCount: rawSeed.sourceCount ?? 1,
          nonce: now(),
        },
      };
    }
    return {
      kind: "open_media_studio",
      target: action.target,
      seed: {
        ...rawSeed,
        nonce: now(),
      },
    };
  }

  if (action.kind === "deep_research") {
    const trimmed = action.prompt.trim();
    if (!trimmed) return { kind: "noop" };
    return {
      kind: "submit_chat_turn",
      prompt: buildDeepResearchPrompt(trimmed, ctx.language),
      groundingMode: "hybrid",
      queueOnly: true,
      autoSaveNote: {
        titlePrefix: DEEP_RESEARCH_PRESET.titlePrefix,
        fallbackTitle: DEEP_RESEARCH_PRESET.title,
      },
    };
  }

  if (action.kind === "grounded_question") {
    const trimmed = action.prompt.trim();
    if (!trimmed) return { kind: "noop" };
    return {
      kind: "submit_chat_turn",
      prompt: trimmed,
      groundingMode: action.groundingMode ?? "strict_sources",
      queueOnly: false,
    };
  }

  if (action.kind === "synthesize_notes") {
    if (action.notes.length === 0) return { kind: "noop" };
    const allocated = allocateNoteContext(
      toNoteContextInputs(action.notes),
      NOTEBOOK_SYNTHESIS_CHAR_BUDGET,
      zh ? "笔记综合" : "Notes Synthesis",
    );
    if (!allocated.combinedMarkdown) return { kind: "noop" };
    const groundingMode: GroundingMode =
      ctx.selectedSourceIds.length > 0 &&
      ctx.currentGroundingMode === "strict_sources"
        ? "strict_sources"
        : ctx.selectedSourceIds.length > 0
          ? "hybrid"
          : "open";
    const prompt = zh
      ? `请综合以下 ${allocated.slices.length} 条研究笔记，结合当前激活的笔记本资料，整理一份结构化综合结论（标注出处引用）：\n\n${allocated.combinedMarkdown}`
      : `Synthesize the following ${allocated.slices.length} research note(s) together with the active notebook sources into a cohesive executive summary with citations:\n\n${allocated.combinedMarkdown}`;
    return {
      kind: "submit_chat_turn",
      prompt,
      groundingMode,
      queueOnly: true,
      autoSaveNote: {
        titlePrefix: "[Synthesis]",
        fallbackTitle: allocated.title,
      },
    };
  }

  // studio_preset (either from StudioTab / NotebookGuide, or targeting selected Notes)
  const { preset, notes } = action;
  const hasNotes = Boolean(notes && notes.length > 0);
  if (!hasNotes && preset.id === "deep_research") {
    return { kind: "compose_research" };
  }
  if (!hasNotes && preset.id === "pdf_pages") {
    return {
      kind: "insert_skill_draft",
      skillName: preset.skillName ?? "pdf",
      groundingMode: preset.groundingMode,
    };
  }

  const basePrompt =
    "promptZh" in preset
      ? zh
        ? preset.promptZh
        : preset.promptEn
      : preset.id === "deep_research"
        ? zh
          ? "请围绕以下选中的笔记本笔记展开深度调研，补充最新外部权威资料与量化数据，输出带完整引用的深度研究报告。"
          : "Run a comprehensive Deep Research investigation building on the selected notes, cross-checking external sources and producing a cited report."
        : zh
          ? "请基于以下选中的笔记内容提取关键信息并生成整理后的文档成果。"
          : "Work from the selected notes below to produce the requested document deliverable.";
  let finalPrompt = basePrompt;
  let groundingMode: GroundingMode = preset.groundingMode;

  if (hasNotes && notes) {
    const allocated = allocateNoteContext(
      toNoteContextInputs(notes),
      NOTEBOOK_SYNTHESIS_CHAR_BUDGET,
      zh ? "选中笔记" : "Selected Notes",
    );
    if (!allocated.combinedMarkdown) return { kind: "noop" };
    const noteBody = zh
      ? `${basePrompt}\n\n请重点基于以下 ${allocated.slices.length} 条选中的笔记完成创作：\n\n${allocated.combinedMarkdown}`
      : `${basePrompt}\n\nBase this deliverable specifically on the following ${allocated.slices.length} selected note(s):\n\n${allocated.combinedMarkdown}`;
    finalPrompt = preset.skillName
      ? setDraftSkill(noteBody, preset.skillName, ctx.language, true)
      : noteBody;
    // When running on selected notes with no active notebook sources, avoid
    // strict_sources fail-closed rejection by running in open mode.
    if (
      groundingMode === "strict_sources" &&
      ctx.selectedSourceIds.length === 0
    ) {
      groundingMode = "open";
    }
  } else if (preset.skillName) {
    finalPrompt = setDraftSkill(
      basePrompt,
      preset.skillName,
      ctx.language,
      true,
    );
  }

  return {
    kind: "submit_chat_turn",
    prompt: finalPrompt,
    groundingMode,
    queueOnly: true,
    autoSaveNote: {
      titlePrefix: preset.titlePrefix,
      fallbackTitle: preset.title,
    },
  };
}
