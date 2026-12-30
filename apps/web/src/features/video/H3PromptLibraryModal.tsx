import { useEffect, useMemo, useState } from "react";
import { CloseIcon, SparkIcon } from "../../ui/Icon.tsx";
import type { H3PromptCategory, H3PromptTemplate } from "./h3-director.ts";
import { H3_PROMPT_CATALOG } from "./h3-prompt-catalog.ts";
import styles from "./H3PromptLibraryModal.module.css";

export interface H3PromptLibraryModalProps {
  language: "en" | "zh";
  hasSubjectContext: boolean;
  onClose: () => void;
  onApplyDirect: (template: H3PromptTemplate) => void;
  onAdaptStyle: (template: H3PromptTemplate) => void;
}

type CategoryFilter = "all" | "official" | H3PromptCategory;

const CATEGORIES: readonly {
  id: CategoryFilter;
  labelZh: string;
  labelEn: string;
}[] = [
  { id: "all", labelZh: "全部", labelEn: "All" },
  { id: "official", labelZh: "官方标杆", labelEn: "Official" },
  { id: "mixed_media", labelZh: "实拍×手绘", labelEn: "Mixed Media" },
  { id: "motion_graphics", labelZh: "动态图形", labelEn: "Motion Graphics" },
  { id: "cinema", labelZh: "影视大片", labelEn: "Cinema" },
  { id: "scifi", labelZh: "科幻与机甲", labelEn: "Sci-Fi & AI" },
  { id: "commercial", labelZh: "商业与产品", labelEn: "Commercial" },
  { id: "stylized", labelZh: "动画与风格化", labelEn: "Stylized" },
  { id: "drama", labelZh: "剧情与纪实", labelEn: "Drama & Doc" },
];

const CATEGORY_LABELS: Record<H3PromptCategory, { zh: string; en: string }> = {
  mixed_media: { zh: "实拍×手绘", en: "Mixed Media" },
  motion_graphics: { zh: "动态图形", en: "Motion Graphics" },
  cinema: { zh: "影视大片", en: "Cinema" },
  scifi: { zh: "科幻与机甲", en: "Sci-Fi & AI" },
  commercial: { zh: "商业与产品", en: "Commercial" },
  stylized: { zh: "动画与风格化", en: "Stylized" },
  drama: { zh: "剧情与纪实", en: "Drama & Doc" },
};

function pacingLabel(
  pacing: H3PromptTemplate["pacing"],
  zh: boolean,
): string {
  if (pacing === "single_take") return zh ? "一镜到底" : "Single take";
  if (pacing === "fast_cuts") return zh ? "卡点快切" : "Fast cuts";
  return zh ? "多镜头分镜" : "Multi-shot";
}

function audioLabel(
  audioMode: H3PromptTemplate["audioMode"],
  zh: boolean,
): string {
  if (audioMode === "ambient_only") return zh ? "纯环境音" : "Ambient only";
  if (audioMode === "dialogue") return zh ? "含对白" : "Dialogue";
  return zh ? "配乐+音效" : "Score + SFX";
}

export function H3PromptLibraryModal({
  language,
  hasSubjectContext,
  onClose,
  onApplyDirect,
  onAdaptStyle,
}: H3PromptLibraryModalProps) {
  const zh = language === "zh";
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return H3_PROMPT_CATALOG.filter((item) => {
      if (category === "official" && !item.official) return false;
      if (
        category !== "all" &&
        category !== "official" &&
        item.category !== category
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        item.titleZh,
        item.titleEn,
        item.summaryZh,
        item.summaryEn,
        item.promptZh,
        item.promptEn,
        item.author,
        ...item.tags,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [category, query]);

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label={zh ? "MiniMax-H3 提示词灵感库" : "MiniMax-H3 Prompt Library"}
      data-h3-library-modal="open"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.sheet}>
        <header className={styles.header}>
          <div className={styles.titleBlock}>
            <div className={styles.titleRow}>
              <h2 className={styles.title}>
                {zh ? "MiniMax-H3 提示词灵感库" : "MiniMax-H3 Prompt Library"}
              </h2>
              <span className={styles.countPill}>
                {filtered.length} / {H3_PROMPT_CATALOG.length}
              </span>
            </div>
            <p className={styles.subtitle}>
              {zh
                ? "精选自 awesome-minimax-h3-prompts（CC BY 4.0）纯文生视频标杆 · 可直接填入，或让 Octos 保留其镜头与声画语法改写你的主题"
                : "Curated pure text-to-video benchmarks from awesome-minimax-h3-prompts (CC BY 4.0) · Insert directly or adapt the directorial style to your topic"}
            </p>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            aria-label={zh ? "关闭灵感库" : "Close prompt library"}
            onClick={onClose}
          >
            <CloseIcon size={16} />
          </button>
        </header>

        <div className={styles.toolbar}>
          <input
            type="search"
            className={styles.searchInput}
            data-h3-library-search="true"
            placeholder={
              zh
                ? "搜索风格、运镜、场景（如：手绘、机甲、赛车、MG动画、皮克斯、微距）…"
                : "Search styles, camera moves, scenes (e.g. hand-drawn, mecha, F1, SaaS, Pixar, macro)…"
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <div className={styles.categoryRow} role="tablist">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={category === cat.id}
                data-h3-library-cat={cat.id}
                className={`${styles.catPill} ${category === cat.id ? styles.catPillActive : ""}`}
                onClick={() => setCategory(cat.id)}
              >
                {zh ? cat.labelZh : cat.labelEn}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.body}>
          {filtered.length === 0 ? (
            <div className={styles.empty}>
              <p>
                {zh
                  ? "没有匹配的 H3 提示词模板，换个关键词试试。"
                  : "No matching H3 templates. Try another keyword."}
              </p>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => {
                  setCategory("all");
                  setQuery("");
                }}
              >
                {zh ? "重置筛选" : "Reset filters"}
              </button>
            </div>
          ) : (
            <div className={styles.grid}>
              {filtered.map((item) => {
                const expanded = expandedId === item.id;
                const promptText = zh ? item.promptZh : item.promptEn;
                return (
                  <article
                    key={item.id}
                    className={styles.card}
                    data-h3-template-card={item.id}
                  >
                    <div className={styles.cardMeta}>
                      {item.official ? (
                        <span className={styles.officialBadge}>
                          {zh ? "官方" : "Official"}
                        </span>
                      ) : null}
                      <span className={styles.catTag}>
                        {zh
                          ? CATEGORY_LABELS[item.category].zh
                          : CATEGORY_LABELS[item.category].en}
                      </span>
                      <span className={styles.specTag}>{item.seconds}s</span>
                      <span className={styles.specTag}>
                        {pacingLabel(item.pacing, zh)}
                      </span>
                      <span className={styles.specTag}>
                        {audioLabel(item.audioMode, zh)}
                      </span>
                    </div>

                    <h3 className={styles.cardTitle}>
                      {zh ? item.titleZh : item.titleEn}
                    </h3>
                    <p className={styles.cardSummary}>
                      {zh ? item.summaryZh : item.summaryEn}
                    </p>

                    <div
                      className={`${styles.promptPreview} ${expanded ? styles.promptPreviewExpanded : ""}`}
                    >
                      <p
                        className={`${styles.promptPreviewText} ${expanded ? styles.promptPreviewTextExpanded : ""}`}
                      >
                        {promptText}
                      </p>
                    </div>

                    <div className={styles.cardFoot}>
                      <div className={styles.cardLinks}>
                        <button
                          type="button"
                          className={styles.textLink}
                          onClick={() =>
                            setExpandedId((cur) =>
                              cur === item.id ? null : item.id,
                            )
                          }
                        >
                          {expanded
                            ? zh
                              ? "收起提示词"
                              : "Collapse"
                            : zh
                              ? "展开全文"
                              : "Expand"}
                        </button>
                        {item.videoUrl ? (
                          <a
                            className={styles.textLink}
                            href={item.videoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {zh ? "参考样片 ↗" : "Sample ↗"}
                          </a>
                        ) : null}
                      </div>

                      <div className={styles.cardActions}>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          data-h3-apply-direct={item.id}
                          onClick={() => onApplyDirect(item)}
                        >
                          {zh ? "直接填入" : "Use prompt"}
                        </button>
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          data-h3-adapt-style={item.id}
                          data-tip={
                            hasSubjectContext
                              ? zh
                                ? "保留该模板的镜头与声画语言，由 Octos 改写当前提示词/笔记"
                                : "Keep this template's camera & audio craft while rewriting your current prompt or notes"
                              : zh
                                ? "由 Octos 按 H3 规范基于该风格展开一段完整分镜脚本"
                                : "Have Octos expand a full H3 storyboard using this style blueprint"
                          }
                          data-tip-side="top"
                          onClick={() => onAdaptStyle(item)}
                        >
                          <SparkIcon size={12} />
                          {zh ? "套用风格改写" : "Adapt style"}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
