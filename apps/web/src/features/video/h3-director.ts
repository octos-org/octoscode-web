import type { NoteContextInput } from "../notebook/note-context.ts";
import {
  STUDIO_NOTE_CONTEXT_CHAR_BUDGET,
  allocateNoteContext,
} from "../notebook/note-context.ts";

export type H3ShotPacing = "auto" | "single_take" | "fast_cuts";
export type H3AudioMode = "ambient_only" | "cinematic_score" | "dialogue";
export type H3PromptCategory =
  | "mixed_media"
  | "motion_graphics"
  | "cinema"
  | "scifi"
  | "commercial"
  | "stylized"
  | "drama";

export interface H3PromptTemplate {
  id: string;
  category: H3PromptCategory;
  official?: boolean;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  promptZh: string;
  promptEn: string;
  seconds: 5 | 8 | 10 | 15;
  pacing: H3ShotPacing;
  audioMode: H3AudioMode;
  author: string;
  videoUrl?: string;
  tags: readonly string[];
}

export type H3DirectorInteractionMode = "storyboard" | "copilot";

export interface H3DirectorPromptInput {
  targetLang: "chinese" | "english";
  seconds: number;
  pacing: H3ShotPacing;
  audioMode: H3AudioMode;
  networkPolicyInstruction: string;
  interactionMode?: H3DirectorInteractionMode | undefined;
  title?: string | undefined;
  currentPrompt?: string | undefined;
  instruction?: string | undefined;
  sourceNotes?: readonly NoteContextInput[] | undefined;
  styleBlueprint?:
    | {
        title: string;
        prompt: string;
      }
    | undefined;
}

function shotTimelineGuidance(seconds: number, pacing: H3ShotPacing): string {
  if (pacing === "single_take") {
    return `Shot pacing: SINGLE CONTINUOUS TAKE (一镜到底, ${seconds}s total). Keep one uninterrupted camera movement from start to finish — do NOT split into numbered shots or hard cuts.`;
  }
  if (pacing === "fast_cuts") {
    const shots = seconds <= 5 ? "2–3" : seconds <= 10 ? "3–5" : "5–7";
    return `Shot pacing: RHYTHMIC FAST CUTS (卡点快切, ${seconds}s total). Split into ${shots} crisp timestamped beats (e.g. 0–2s, 2–4s...) using explicit hard cuts / whip pans / match cuts, switching shot sizes dramatically between consecutive cuts.`;
  }
  if (seconds <= 5) {
    return "Shot pacing: AUTO STORYBOARD (5s total). Use 1–2 concise timestamped shots (e.g. 0–2s establishing, 2–5s key action & close-up) with explicit cut continuity.";
  }
  if (seconds <= 10) {
    return `Shot pacing: AUTO STORYBOARD (${seconds}s total). Break into 2–3 timestamped shots (e.g. 0–3s wide establishing, 3–6s medium action, 6–${seconds}s close-up payoff) using layered shot progression (wide -> medium -> close-up) and explicit cut types (cut / fade / occlusion transition).`;
  }
  return `Shot pacing: AUTO STORYBOARD (${seconds}s total). Break into 3–5 timestamped shots across 0–${seconds}s with clear shot sizes, camera moves, spatial continuity, and explicit transition cues.`;
}

function audioGuidance(
  audioMode: H3AudioMode,
  targetLang: "chinese" | "english",
): string {
  if (audioMode === "ambient_only") {
    const noBgmLine =
      targetLang === "chinese"
        ? "非叙事性音乐：N/A"
        : '"non_diegetic_music": N/A';
    return `Audio design: DIEGETIC AMBIENT & FOLEY ONLY (NO background music). Describe concrete physical sound effects (footsteps, wind, engine roar, fabric rustle, rain, clinks) synced to visible actions, and end the prompt on its own final line with exact text: ${noBgmLine}`;
  }
  if (audioMode === "dialogue") {
    return 'Audio design: SPOKEN DIALOGUE + AMBIENT SOUND. Write the EXACT quoted spoken words (e.g. 她说：“...” or She says: "...") and strictly size word count to fit each shot\'s seconds so lip-sync stays natural (roughly 2–4 words per second). Identify on-screen vs off-screen speaker clearly (J-cut/L-cut allowed when stated explicitly).';
  }
  return "Audio design: CINEMATIC SCORE + LAYERED FOLEY. Specify synchronized ambient sound effects plus musical mood, instrumentation, and beat hits aligned with key visual cuts.";
}

function lengthBudgetGuidance(
  seconds: number,
  targetLang: "chinese" | "english",
): string {
  if (targetLang === "chinese") {
    if (seconds <= 5) {
      return "Length budget: keep the entire prompt crisp and high-signal (around 160–320 Chinese characters).";
    }
    if (seconds <= 10) {
      return "Length budget: keep the entire prompt dense and focused (around 280–550 Chinese characters).";
    }
    return "Length budget: keep the entire prompt structured and tight (around 450–850 Chinese characters).";
  }
  if (seconds <= 5) {
    return "Length budget: keep the entire prompt crisp and high-signal (around 90–160 English words).";
  }
  if (seconds <= 10) {
    return "Length budget: keep the entire prompt dense and focused (around 150–260 English words).";
  }
  return "Length budget: keep the entire prompt structured and tight (around 220–380 English words).";
}

/**
 * Builds an Octos Video Director prompt grounded in the official MiniMax H3
 * prompting specification (core concept + timestamped shot progression +
 * observable physical motion + exact camera terms + synchronized stereo audio).
 */
export function buildH3DirectorPrompt(input: H3DirectorPromptInput): string {
  const targetLangName = input.targetLang === "chinese" ? "Chinese" : "English";
  const allocatedNotes =
    input.sourceNotes && input.sourceNotes.length > 0
      ? allocateNoteContext(
          input.sourceNotes,
          STUDIO_NOTE_CONTEXT_CHAR_BUDGET,
          input.title || "Video",
        )
      : null;

  const interactionMode: H3DirectorInteractionMode =
    input.interactionMode ?? "storyboard";

  const storyboardFormatGuide =
    input.targetLang === "chinese"
      ? input.pacing === "single_take"
        ? "Use clean H3 structure:\n【核心创意】一句话锁定主体、地点、事件、画幅（16:9）与影调风格，明确一镜到底。\n【画面过程】按时间推进写清具体可观察的画面、景别变化、运镜轨迹与声画细节。\n【声音与约束】写明环境音/音效层次与关键禁止项（需要无配乐时末行写“非叙事性音乐：N/A”）。"
        : "Use clean H3 structure:\n【核心创意】一句话锁定主体、地点、事件、画幅（16:9）、视觉风格与剪辑节奏。\n【画面过程】按时间戳分段（如 0–3 秒：... / 3–6 秒：...），每段写清景别 + 具体可观察动作 + 精确运镜 + 切镜方式 + 台词原文（如有）+ 音效。\n【声音与约束】写明声音氛围与关键画面禁止项（需要无配乐时末行写“非叙事性音乐：N/A”）。"
      : input.pacing === "single_take"
        ? 'Use clean H3 structure:\n[Core Concept] One sentence locking subject, location, action, 16:9 framing, visual style, and continuous single-take camera.\n[Visual Progression] Concrete chronological camera movement, observable actions, lighting/material changes, and synced audio.\n[Audio & Constraints] Specific soundscape layers and key visual constraints (if no BGM requested, end with "non_diegetic_music": N/A).'
        : 'Use clean H3 structure:\n[Core Concept] One sentence locking subject, location, action, 16:9 framing, visual style, and editing rhythm.\n[Shot Progression] Timestamped shots (e.g. 0–3s: ... / 3–6s: ...), specifying shot size + observable action + exact camera move + cut type + exact quoted dialogue/on-screen text (if any) + synced sound effects.\n[Audio & Constraints] Soundscape layers and key visual constraints (if no BGM requested, end with "non_diegetic_music": N/A).';

  const formatGuide =
    interactionMode === "copilot"
      ? [
          "Response behavior (collaborative Video Director mode):",
          "- If the user is asking a factual question, asking what happened in a year/event, critiquing, brainstorming ideas, or asking for advice without requesting a rewritten prompt yet: answer conversationally and thoroughly in the chat (using web/workspace tools first when facts are needed). Do NOT emit `<video_prompt>` in that case.",
          "- If the user asks you to write, draft, rewrite, expand, or refine the video script/prompt (or asks you to research real events and turn them into a video script): you may include a brief note explaining key choices, and wrap the complete render-ready MiniMax-H3 prompt inside exact tags:\n<video_prompt>\n...complete MiniMax-H3 prompt...\n</video_prompt>",
          `- Inside <video_prompt>, follow the MiniMax-H3 format strictly:\n${storyboardFormatGuide}`,
        ].join("\n")
      : `Output ONLY the final MiniMax-H3 prompt directly (no Markdown code fences, no preamble, no explanations). ${storyboardFormatGuide}`;

  const sections: string[] = [
    interactionMode === "copilot"
      ? `You are the Octos Video Studio Director & Creative Copilot collaborating with the user strictly in ${targetLangName} to research topics, discuss creative direction, and craft production-ready MiniMax-H3 text-to-video + synchronized 32 kHz stereo audio prompts.`
      : `You are the Octos MiniMax-H3 Video Director writing a production-ready text-to-video + synchronized 32 kHz stereo audio prompt strictly in ${targetLangName}.`,
    input.networkPolicyInstruction,
    "MiniMax-H3 craft rules:\n- Prefer concrete, directly observable actions, physical reactions, textures, and lighting shifts over abstract metaphors.\n- Use precise camera language (wide/medium/close-up, dolly-in, push-in, whip pan, handheld micro-shake; for orbital camera moves write `truck left + pan right` or `truck right + pan left` instead of vague orbiting).\n- Put any exact on-screen text/titles/logos in quotation marks.\n- Keep the entire prompt tight, vivid, and directly renderable (no reference-image anchors like @图片1 or Image 1 since this is pure text-to-video).",
    shotTimelineGuidance(input.seconds, input.pacing),
    audioGuidance(input.audioMode, input.targetLang),
    lengthBudgetGuidance(input.seconds, input.targetLang),
    `${formatGuide}\nDo NOT call exec_command or write_file.`,
  ];

  if (input.styleBlueprint) {
    sections.push(
      `Style blueprint to adapt (preserve its cinematography, pacing, camera craft, editing cadence, lighting texture, and audio grammar — but replace the subject/content with the user's topic/notes below):\nBlueprint title: ${input.styleBlueprint.title}\n${input.styleBlueprint.prompt}`,
    );
  }
  if (input.currentPrompt?.trim()) {
    sections.push(`Current scene prompt:\n${input.currentPrompt.trim()}`);
  }
  if (allocatedNotes?.combinedMarkdown) {
    sections.push(`Reference notes:\n${allocatedNotes.combinedMarkdown}`);
  }
  if (input.instruction?.trim()) {
    sections.push(`User instruction:\n${input.instruction.trim()}`);
  } else if (!input.currentPrompt?.trim() && input.title?.trim()) {
    sections.push(`Topic: ${input.title.trim()}`);
  }

  return sections.join("\n\n");
}
