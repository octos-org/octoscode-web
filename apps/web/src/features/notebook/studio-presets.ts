import type { GroundingMode } from "@octos-org/octoscode-client/protocol";
import type { TimelineEntry } from "../timeline/model.ts";

export function studioNoteForTurn(
  timeline: readonly TimelineEntry[],
  turnId: string,
  titlePrefix: string,
  label: string,
) {
  const reply = timeline.findLast(
    (entry) =>
      entry.turnId === turnId &&
      entry.kind === "assistant" &&
      entry.body.trim(),
  );
  if (!reply) return null;
  const heading = /^#{1,6}\s+(.+)$/m.exec(reply.body);
  const contentMarkdown =
    heading && heading.index < 240
      ? reply.body.slice(heading.index).trim()
      : reply.body;
  const title =
    heading?.[1]?.trim().slice(0, 56) ||
    contentMarkdown
      .split("\n")
      .find((line) => line.trim())
      ?.replace(/^#+\s*/, "")
      .slice(0, 48) ||
    label;
  return {
    entryId: reply.id,
    title: `${titlePrefix} ${title}`,
    contentMarkdown,
    ...(reply.citations?.length ? { citations: reply.citations } : {}),
  };
}

interface StudioPresetInfo {
  title: string;
  description: string;
  titlePrefix: string;
  groundingMode: Exclude<GroundingMode, "open">;
  skillName?: string;
  requiresSources?: boolean;
}

export const DEEP_RESEARCH_PRESET = {
  id: "deep_research",
  title: "Deep Research",
  description: "Choose a topic and ask for a cited report or an editable PPTX",
  titlePrefix: "[Studio: Deep Research]",
  groundingMode: "hybrid",
  skillName: "deep-research",
  requiresSources: false,
} as const;

const PDF_PAGES_PRESET = {
  id: "pdf_pages",
  title: "Work with a PDF",
  description:
    "Name a workspace PDF and choose pages to read, extract or rearrange",
  titlePrefix: "[Studio: PDF]",
  groundingMode: "hybrid",
  skillName: "pdfcraft",
  requiresSources: false,
} as const;

export type StudioPreset =
  | typeof DEEP_RESEARCH_PRESET
  | typeof PDF_PAGES_PRESET
  | (StudioPresetInfo & {
      id:
        | "briefing"
        | "study_guide"
        | "faq"
        | "timeline"
        | "comparison"
        | "deck_outline"
        | "podcast_episode"
        | "pptx_deck"
        | "editorial_publication"
        | "interactive_website"
        | "financial_analysis";
      promptEn: string;
      promptZh: string;
    });

export const STUDIO_PRESETS: readonly StudioPreset[] = [
  {
    id: "briefing",
    title: "Briefing Doc",
    description:
      "Executive summary, core themes, cited proof points, and open risks",
    titlePrefix: "[Studio: Briefing Doc]",
    groundingMode: "strict_sources",
    requiresSources: true,
    promptEn:
      "Generate an executive Briefing Document grounded strictly in the active notebook sources. Structure it with: (1) Executive Summary, (2) Key Themes & Findings with inline [N] citations, (3) Key Metrics & Commitments, and (4) Open Risks or Gaps.",
    promptZh:
      "请严格基于当前选中的笔记本资料生成一份高管简报（Briefing Doc）。结构包含：（1）核心摘要，（2）关键主题与发现（每项事实附带 [N] 行内引用），（3）关键指标与承诺，（4）尚未解决的风险或信息缺口。",
  },
  {
    id: "study_guide",
    title: "Study Guide",
    description: "Key concepts, glossary table, and review Q&A with citations",
    titlePrefix: "[Studio: Study Guide]",
    groundingMode: "strict_sources",
    requiresSources: true,
    promptEn:
      "Create a structured Study Guide grounded strictly in the active notebook sources. Include: (1) Core Concepts, (2) a Markdown Glossary Table defining key terms with [N] citations, and (3) 6 Short-Answer Review Questions followed by a cited Answer Key.",
    promptZh:
      "请严格基于当前选中的笔记本资料生成一份学习指南（Study Guide）。包含：（1）核心概念，（2）Markdown 术语表（附 [N] 引用），（3）6 道简答题及带引用的参考答案。",
  },
  {
    id: "faq",
    title: "FAQ",
    description:
      "Top stakeholder questions answered directly from your sources",
    titlePrefix: "[Studio: FAQ]",
    groundingMode: "strict_sources",
    requiresSources: true,
    promptEn:
      "Produce an enterprise FAQ (8 concise Q&As) answering the most important stakeholder questions strictly from the active notebook sources. Cite every factual answer inline with [N].",
    promptZh:
      "请严格基于当前选中的笔记本资料整理一份企业常见问题解答（FAQ，8 组精炼问答），每条事实性回答均须附带 [N] 行内引用。",
  },
  {
    id: "timeline",
    title: "Timeline",
    description: "Chronological milestones, owners, and impact with citations",
    titlePrefix: "[Studio: Timeline]",
    groundingMode: "strict_sources",
    requiresSources: true,
    promptEn:
      "Extract a chronological Timeline from the active notebook sources as a Markdown table with columns: Date / Phase | Milestone / Event | Owner / Entity | Impact & Citations [N]. Note any undated items separately.",
    promptZh:
      "请严格从当前选中的笔记本资料中提取按时间排序的里程碑时间线（Markdown 表格：日期/阶段 | 事件 | 责任方 | 影响与 [N] 引用）。无明确日期的事项请单独列出。",
  },
  {
    id: "comparison",
    title: "Comparison Matrix",
    description:
      "Cross-source table highlighting consensus, deltas, and contradictions",
    titlePrefix: "[Studio: Comparison Matrix]",
    groundingMode: "strict_sources",
    requiresSources: true,
    promptEn:
      "Build a cross-document Comparison Matrix across the active notebook sources using `notebook_retrieve` (targeting individual sources with `source_ids` where helpful). Present a Markdown comparison table followed by a bullet list of consensus points and contradictions, citing [N] on every cell/claim.",
    promptZh:
      "请对比当前选中的多份笔记本资料（必要时按 `source_ids` 分别检索），生成一份跨文档对比矩阵（Markdown 表格），并总结共识与差异/冲突点，每项均附 [N] 引用。",
  },
  {
    id: "deck_outline",
    title: "Executive Deck Outline",
    description:
      "Slide-by-slide narrative with talking points and proof points",
    titlePrefix: "[Studio: Deck Outline]",
    groundingMode: "strict_sources",
    requiresSources: true,
    promptEn:
      "Draft an 8-slide Executive Presentation Outline grounded strictly in the active notebook sources. For each slide provide: Slide Title, Key Message, 3–4 Bullet Talking Points with inline [N] citations, and Recommended Visual/Chart.",
    promptZh:
      "请严格基于当前选中的笔记本资料起草一份 8 页高管演示文稿大纲（Deck Outline）。每页包含：标题、核心结论、3-4 条带 [N] 引用的要点，以及建议配图/图表类型。",
  },
];

export const SKILL_STUDIO_PRESETS: readonly StudioPreset[] = [
  {
    id: "podcast_episode",
    title: "AI Podcast Episode",
    description:
      "Read podcast-voice skill to script a grounded two-host episode and render MP3",
    titlePrefix: "[Studio: Podcast]",
    groundingMode: "hybrid",
    skillName: "podcast-voice",
    requiresSources: true,
    promptEn:
      "Read `podcast-voice/SKILL.md` and use `notebook_retrieve` to script a grounded 8–12 turn two-host NotebookLM podcast from the active sources, then synthesize `output/podcast.mp3` via `$OCTOS_TTS_URL/v1/audio/podcast`. Return the saved audio path, voices used, and the written dialogue transcript with [N] inline citations.",
    promptZh:
      "请先读取 `podcast-voice/SKILL.md` 并结合 `notebook_retrieve`，围绕当前选中的笔记本资料撰写一段 8–12 轮双人对话播客脚本，并调用 `$OCTOS_TTS_URL/v1/audio/podcast` 合成保存 `output/podcast.mp3`；回复中提供音频路径、所用音色以及附带 [N] 行内引用的完整逐字稿。",
  },
  {
    id: "pptx_deck",
    title: "Editable PPTX Deck",
    description:
      "Create an editable PowerPoint with the pptx skill and Office tools",
    titlePrefix: "[Studio: PPTX Deck]",
    groundingMode: "hybrid",
    skillName: "pptx",
    requiresSources: true,
    promptEn:
      "Read `pptx/SKILL.md` and retrieve the selected sources with `notebook_retrieve`. Create an editable .pptx in this workspace using the Office MCP tools. For a simple title-and-bullets presentation, call `mcp__office__office_create_pptx` directly with output and slides, then check the text with `mcp__office__office_extract`. For a designed deck, follow the skill's native layout and review instructions with `mcp__office__pptx_tool`. For editable flat illustrations, use VectorCraft via artwork_layers[].vectorize and group related parts. Use image generation only if installed and needed. Report the saved .pptx path and summarize the source facts with [N] citations.",
    promptZh:
      "请先读取 `pptx/SKILL.md`，用 `notebook_retrieve` 检索选中的资料，通过 Office MCP 在当前工作区生成可编辑的 .pptx。仅需标题和要点的简单演示稿，请直接调用 `mcp__office__office_create_pptx`，传入 output 和 slides，再用 `mcp__office__office_extract` 核对文字。需要设计排版时，按技能中的原生排版与审阅流程使用 `mcp__office__pptx_tool`。需要可编辑的扁平插画时，用 artwork_layers[].vectorize 调用 VectorCraft，将相关部件分组。只在已安装且需要配图时使用图片生成技能。回复中给出保存的 .pptx 路径，并在摘要中用 [N] 引用资料。",
  },
  {
    id: "editorial_publication",
    title: "Editorial report",
    description:
      "Lay out selected sources as a print PDF and an editable DesignCraft file",
    titlePrefix: "[Studio: DesignCraft]",
    groundingMode: "hybrid",
    skillName: "designcraft-editorial",
    requiresSources: true,
    promptEn:
      "Read the designcraft-editorial skill. Use the selected material returned by notebook_retrieve to write a concise editorial report. Keep each passage’s exact [N] index even when the PDF page or section number differs. Quote verbatim. Work from those excerpts without searching the filesystem for originals. Use a text-led layout when images are unavailable. Follow the skill’s build example in the Office designcraft_tool to create a clear type hierarchy and columns. Save an editable .designcraft document and a print PDF to new workspace paths. Check the preview, overset text, fonts, print preflight and citations. Share the PDF and editable file paths together with any outstanding issues.",
    promptZh:
      "请阅读 designcraft-editorial 技能，根据 notebook_retrieve 返回的所选资料撰写精简专题报告。每处引用保留原段的 [N] 检索编号，另记页码和图号，直接引语须与原文一致。直接使用检索到的内容，无需在磁盘上寻找原件。没有配图时采用文字版。参考技能中的 build 示例，用 Office 的 designcraft_tool 安排标题层级和分栏，在工作区以新文件名保存可编辑的 .designcraft 源文件及印刷 PDF。复核预览、文字溢出、字体、印前检查和引用。完成后一起给出 PDF 与可编辑源文件路径，说明尚未解决的问题。",
  },
  PDF_PAGES_PRESET,
  {
    id: "interactive_website",
    title: "Interactive Website & Publish",
    description:
      "Build a cited interactive HTML microsite ready to preview or publish",
    titlePrefix: "[Studio: Website]",
    groundingMode: "hybrid",
    skillName: "web-publish",
    requiresSources: true,
    promptEn:
      "Read `web-publish/SKILL.md` and use `notebook_retrieve` to build a responsive, offline-capable interactive HTML microsite saved to `site/index.html` with KPI cards, filterable tables or charts, light/dark toggle, and clickable [N] source citations linked to an evidence appendix. Report the workspace path and how to publish when ready.",
    promptZh:
      "请先读取 `web-publish/SKILL.md` 并结合 `notebook_retrieve`，基于当前选中资料构建一个可离线打开的响应式交互网页 `site/index.html`（含核心指标卡、可筛选表格/图表、深浅色切换与可点击 [N] 来源证据附录），汇报文件路径并说明发布方式。",
  },
  DEEP_RESEARCH_PRESET,
  {
    id: "financial_analysis",
    title: "Financial Analysis & Model",
    description:
      "Run statements, variance bridges, cash forecasts, and DCF valuation via financial-analysis skill",
    titlePrefix: "[Studio: Financial Analysis]",
    groundingMode: "hybrid",
    skillName: "financial-analysis",
    requiresSources: true,
    promptEn:
      "Read `financial-analysis/SKILL.md` and use `notebook_retrieve` to analyze financial statements, metrics, budgets, cash flows, or valuation inputs from the active notebook sources. Produce a reconciled management summary with inline [N] citations, variance/margin tables, and an `.xlsx` analysis workbook when structured figures are available.",
    promptZh:
      "请先读取 `financial-analysis/SKILL.md` 并配合 `notebook_retrieve`，对当前选中资料中的财务报表、指标、预算差异、现金流或估值输入进行核对与建模，输出带 [N] 行内引用的管理层摘要、差异/利润率对比表，并在具备结构化数据时交付可复算的 `.xlsx` 工作簿。",
  },
];

export function studioBadgeForTitle(title: string): string | null {
  const match = /^\[Studio:\s*([^\]]+)\]/i.exec(title.trim());
  return match?.[1]?.trim() ?? null;
}

export function stripStudioPrefix(title: string): string {
  return title.replace(/^\[Studio:\s*[^\]]+\]\s*/i, "").trim() || title;
}
