export interface StudioPreset {
  id:
    | "briefing"
    | "study_guide"
    | "faq"
    | "timeline"
    | "comparison"
    | "deck_outline";
  title: string;
  description: string;
  titlePrefix: string;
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
    promptEn:
      "Draft an 8-slide Executive Presentation Outline grounded strictly in the active notebook sources. For each slide provide: Slide Title, Key Message, 3–4 Bullet Talking Points with inline [N] citations, and Recommended Visual/Chart.",
    promptZh:
      "请严格基于当前选中的笔记本资料起草一份 8 页高管演示文稿大纲（Deck Outline）。每页包含：标题、核心结论、3-4 条带 [N] 引用的要点，以及建议配图/图表类型。",
  },
];

export function studioBadgeForTitle(title: string): string | null {
  const match = /^\[Studio:\s*([^\]]+)\]/i.exec(title.trim());
  return match?.[1]?.trim() ?? null;
}

export function stripStudioPrefix(title: string): string {
  return title.replace(/^\[Studio:\s*[^\]]+\]\s*/i, "").trim() || title;
}
