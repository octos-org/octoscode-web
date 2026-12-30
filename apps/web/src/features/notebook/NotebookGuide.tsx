import { useRef, useState, type DragEvent as ReactDragEvent } from "react";
import {
  BookOpenIcon,
  FolderIcon,
  GlobeIcon,
  ShieldIcon,
  SparkIcon,
  StickyNoteIcon,
  UploadIcon,
} from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { SensitivityBadge, highestSensitivity } from "./SensitivityBadge.tsx";
import { STUDIO_PRESETS, type StudioPreset } from "./studio-presets.ts";
import type { NotebookController } from "./use-notebook.ts";
import styles from "./NotebookGuide.module.css";

interface NotebookGuideProps {
  notebook: Pick<
    NotebookController,
    "sources" | "canWrite" | "busy" | "groundingMode" | "addFiles"
  >;
  language: "en" | "zh";
  onAskQuestion: (prompt: string) => void;
  onGeneratePreset: (preset: StudioPreset) => void;
  onOpenSources: (intent?: "text" | "url" | "workspace") => void;
  onClose?: (() => void) | undefined;
}

const ACCEPTED_FILES =
  ".pdf,.docx,.pptx,.xlsx,.md,.markdown,.txt,.csv,.tsv,.json,.html,.htm";

/**
 * Blank-canvas Enterprise Notebook Guide:
 * - 0 sources: centered drag-and-drop onboarding + upload/paste/URL/workspace CTAs
 * - >=1 sources: corpus summary, highest active sensitivity posture, 4 Quick Studio
 *   deliverable launchers, and source-grounded starter question chips.
 */
export function NotebookGuide({
  notebook,
  language,
  onAskQuestion,
  onGeneratePreset,
  onOpenSources,
  onClose,
}: NotebookGuideProps) {
  const t = useUiText();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const activeSources = notebook.sources.filter(
    (s) => s.selected && s.status === "ready",
  );
  const totalPages = activeSources.reduce(
    (sum, s) => sum + (s.page_count ?? 0),
    0,
  );
  const totalWords = activeSources.reduce((sum, s) => sum + s.word_count, 0);
  const topSensitivity = highestSensitivity(activeSources);
  const sourceNames = activeSources
    .slice(0, 3)
    .map((s) => s.title)
    .join(", ");

  const quickPresets = STUDIO_PRESETS.slice(0, 4);

  const starterQuestions =
    language === "zh"
      ? [
          `请总结当前选中资料（${sourceNames || "全部资料"}）的核心结论与关键指标，并附行内引用。`,
          "跨文档对比这些资料的异同点、假设前提与潜在冲突，逐条给出出处。",
          "提取所有关键数字、时间节点、责任主体与待办事项，按表格整理并标注引用。",
          "这些资料中还有哪些尚未回答的问题、风险缺口或需要补充验证的依据？",
        ]
      : [
          `Summarize the core findings and key metrics across ${sourceNames || "the selected sources"} with inline citations.`,
          "Compare methodologies, assumptions, and any contradictions across the active sources with exact citations.",
          "Extract all quantitative metrics, dates, owners, and action items into a cited Markdown table.",
          "What open risks, unanswered questions, or evidence gaps remain in the selected sources?",
        ];

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (!notebook.canWrite) return;
    const files = [...event.dataTransfer.files];
    if (files.length) void notebook.addFiles(files);
  };

  if (notebook.sources.length === 0) {
    return (
      <section className={styles.guide} aria-label={t("Notebook guide")}>
        <div
          className={`${styles.dropHero}${dragging ? ` ${styles.dropHeroActive}` : ""}`}
          onDragOver={(event) => {
            if (!notebook.canWrite) return;
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(event) => {
            if (
              event.currentTarget.contains(event.relatedTarget as Node | null)
            ) {
              return;
            }
            setDragging(false);
          }}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            accept={ACCEPTED_FILES}
            aria-label={t("Upload notebook sources")}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              if (files.length) void notebook.addFiles(files);
            }}
          />
          <div className={styles.heroIcon}>
            <BookOpenIcon size={24} />
          </div>
          <h2 className={styles.heroTitle}>
            {t("Add sources to ground this notebook")}
          </h2>
          <p className={styles.heroSubtitle}>
            {t(
              "Upload PDF, DOCX, PPTX, XLSX, Markdown, CSV, or paste notes and URLs. In Sources-only mode, every claim is grounded exclusively in your selected sources with clickable [1] citations.",
            )}
          </p>
          <div className={styles.heroActions}>
            <button
              type="button"
              className={styles.primaryCta}
              disabled={!notebook.canWrite || notebook.busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadIcon size={15} />
              {t("Upload sources")}
            </button>
            <button
              type="button"
              className={styles.secondaryCta}
              onClick={() => onOpenSources("text")}
            >
              <StickyNoteIcon size={14} />
              {t("Paste text")}
            </button>
            <button
              type="button"
              className={styles.secondaryCta}
              onClick={() => onOpenSources("url")}
            >
              <GlobeIcon size={14} />
              {t("Add URL")}
            </button>
            <button
              type="button"
              className={styles.secondaryCta}
              onClick={() => onOpenSources("workspace")}
            >
              <FolderIcon size={14} />
              {t("Workspace file")}
            </button>
          </div>
          <p className={styles.heroHint}>
            <ShieldIcon size={13} />
            {t(
              "Fail-closed grounding: no shell, workspace, or web tools run in Sources-only mode.",
            )}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.guide} aria-label={t("Notebook guide")}>
      <div className={styles.overviewCard}>
        <div className={styles.overviewHead}>
          <div className={styles.overviewTitleRow}>
            <BookOpenIcon size={18} className={styles.accentIcon} />
            <h2 className={styles.overviewTitle}>{t("Notebook guide")}</h2>
          </div>
          <div className={styles.overviewBadges}>
            <SensitivityBadge label={topSensitivity ?? undefined} compact />
            <span className={styles.modeBadge}>
              <ShieldIcon size={12} />
              {notebook.groundingMode === "strict_sources"
                ? t("Sources only")
                : notebook.groundingMode === "hybrid"
                  ? t("Sources + tools")
                  : t("Standard")}
            </span>
            {onClose ? (
              <button
                type="button"
                className={styles.secondaryCta}
                onClick={onClose}
              >
                {t("Close")}
              </button>
            ) : null}
          </div>
        </div>
        <p className={styles.overviewStats}>
          {t("{selected} of {total} sources active", {
            selected: activeSources.length,
            total: notebook.sources.length,
          })}
          {totalPages > 0
            ? ` · ${t("{pages} pages", { pages: totalPages })}`
            : ""}
          {` · ${t("{words} words", { words: totalWords.toLocaleString() })}`}
        </p>

        <div className={styles.sectionBlock}>
          <div className={styles.blockLabel}>
            <SparkIcon size={14} className={styles.accentIcon} />
            <strong>{t("Quick Studio")}</strong>
          </div>
          <div className={styles.studioStrip}>
            {quickPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={styles.studioChip}
                disabled={activeSources.length === 0 || !notebook.canWrite}
                onClick={() => onGeneratePreset(preset)}
              >
                <strong>{t(preset.title)}</strong>
                <span>{t(preset.description)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={styles.sectionBlock}>
          <strong className={styles.blockLabel}>
            {t("Suggested grounded questions")}
          </strong>
          <div className={styles.questionList}>
            {starterQuestions.map((question) => (
              <button
                key={question}
                type="button"
                className={styles.questionChip}
                disabled={activeSources.length === 0}
                onClick={() => onAskQuestion(question)}
              >
                {question}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
