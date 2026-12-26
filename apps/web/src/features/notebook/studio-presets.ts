import type { GroundingMode } from "@octos-org/octoscode-client/protocol";

export interface StudioPreset {
  id:
    | "briefing"
    | "study_guide"
    | "faq"
    | "timeline"
    | "comparison"
    | "deck_outline"
    | "pptx_deck"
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
    id: "pptx_deck",
    title: "Editable PPTX Deck",
    description:
      "Use installed pptx / office skill to generate a real editable .pptx presentation",
    titlePrefix: "[Studio: PPTX Deck]",
    groundingMode: "hybrid",
    skillName: "pptx",
    requiresSources: true,
    promptEn:
      "Use the installed `pptx` / `office` Octos skill (`octos-office` MCP) together with `notebook_retrieve` to synthesize the active notebook sources into an executive-ready, natively editable `.pptx` deck saved in the workspace. Cite source facts inline with [N] in your summary and report the delivered `.pptx` file path.",
    promptZh:
      "请结合已安装的 `pptx` / `office` Octos 技能（`octos-office` MCP）与 `notebook_retrieve`，基于当前选中的笔记本资料生成一份可直接编辑的高管 `.pptx` 演示文稿并保存到工作区；在回复摘要中附带 [N] 行内引用并给出交付的 `.pptx` 文件路径。",
  },
  {
    id: "deep_research",
    title: "Deep Research Report",
    description:
      "Combine notebook sources with multi-round web deep-research & citations",
    titlePrefix: "[Studio: Deep Research]",
    groundingMode: "hybrid",
    skillName: "deep-research",
    requiresSources: false,
    promptEn:
      "Use the installed `deep-research` / `web-tools` Octos skill alongside `notebook_retrieve` to run a structured multi-round research investigation that cross-checks our active notebook sources against authoritative external references. Deliver a cited executive research report separating internal source citations [N] from external web URLs.",
    promptZh:
      "请结合已安装的 `deep-research` / `web-tools` Octos 技能与 `notebook_retrieve`，围绕当前笔记本资料开展多轮深度调研与外部交叉验证，输出带引用的深度研究报告，清晰区分内部来源引用 [N] 与外部权威链接。",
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
      "Follow the installed `financial-analysis` Octos skill (`SKILL.md` and its `finance.py` / `valuation.py` / `workbook.py` helpers) together with `notebook_retrieve` to analyze all financial statements, metrics, budgets, cash flows, or valuation inputs from the active notebook sources. Produce a reconciled management summary with inline [N] citations, variance/margin tables, and an `.xlsx` analysis workbook when structured figures are available.",
    promptZh:
      "请遵循已安装的 `financial-analysis` Octos 技能（`SKILL.md` 及 `finance.py`/`valuation.py`/`workbook.py` 辅助工具）并配合 `notebook_retrieve`，对当前选中资料中的财务报表、指标、预算差异、现金流或估值输入进行严谨分析与核对，输出带 [N] 行内引用的管理层分析摘要、差异/利润率对比表，并在具备结构化数据时交付可复算的 `.xlsx` 分析工作簿。",
  },
];

export function studioBadgeForTitle(title: string): string | null {
  const match = /^\[Studio:\s*([^\]]+)\]/i.exec(title.trim());
  return match?.[1]?.trim() ?? null;
}

export function stripStudioPrefix(title: string): string {
  return title.replace(/^\[Studio:\s*[^\]]+\]\s*/i, "").trim() || title;
}
