import type { GroundingMode } from "@octos-org/octoscode-client/protocol";

export interface StudioPreset {
  id:
    | "briefing"
    | "study_guide"
    | "faq"
    | "timeline"
    | "comparison"
    | "deck_outline"
    | "podcast_episode"
    | "pptx_deck"
    | "interactive_website"
    | "deep_research"
    | "financial_analysis";
  title: string;
  description: string;
  titlePrefix: string;
  groundingMode: Exclude<GroundingMode, "open">;
  skillName?: string;
  requiresSources?: boolean;
  promptEn: string;
  promptZh: string;
}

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
      "Use pptx / office & image-gen skills to build an editable .pptx deck",
    titlePrefix: "[Studio: PPTX Deck]",
    groundingMode: "hybrid",
    skillName: "pptx",
    requiresSources: true,
    promptEn:
      "Read `pptx/SKILL.md` (and `image-gen/SKILL.md` if cover artwork helps) and use `octos-office` MCP with `notebook_retrieve` to synthesize the active notebook sources into an executive-ready, natively editable `.pptx` deck saved in the workspace. Cite source facts inline with [N] in your summary and report the delivered `.pptx` file path.",
    promptZh:
      "请先读取 `pptx/SKILL.md`（如需封面配图可按需读取 `image-gen/SKILL.md`），结合 `octos-office` MCP 与 `notebook_retrieve`，基于当前选中的笔记本资料生成一份可直接编辑的高管 `.pptx` 演示文稿并保存到工作区；在回复摘要中附带 [N] 行内引用并给出交付的 `.pptx` 文件路径。",
  },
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
  {
    id: "deep_research",
    title: "Deep Research Report",
    description:
      "Run multi-round web deep_research workflow cross-checked with notebook sources",
    titlePrefix: "[Studio: Deep Research]",
    groundingMode: "hybrid",
    skillName: "deep-research",
    requiresSources: false,
    promptEn:
      'Read `deep-research/SKILL.md`, gather active notebook evidence with `notebook_retrieve`, and call `workflow_run` with `driver: "web-tools"` and `workflow: "deep_research"` to cross-check against authoritative external sources. Deliver a cited executive research report separating internal source citations [N] from external web URLs.',
    promptZh:
      '请先读取 `deep-research/SKILL.md`，用 `notebook_retrieve` 提取当前笔记本资料，并调用 `workflow_run`（`driver: "web-tools"`, `workflow: "deep_research"`）开展多轮深度调研与外部交叉验证，输出清晰区分内部引用 [N] 与外部权威链接的研究报告。',
  },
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
