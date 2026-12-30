import type { InstalledSkill } from "@octos-org/octospace-client/skills";
import { useSkillsList } from "../skills/use-skills-list.ts";
import { lazy, Suspense, useState } from "react";
import type {
  CitationRef,
  NotebookNoteRecord,
} from "@octos-org/octospace-client/protocol";
import type { MediaCapabilities } from "@octos-org/octospace-client/media-proxy";
import {
  AlertTriangleIcon,
  BookOpenIcon,
  CopyIcon,
  DownloadIcon,
  FileIcon,
  GlobeIcon,
  LayersIcon,
  SparkIcon,
  StickyNoteIcon,
} from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { AudioOverviewCard } from "./AudioOverviewCard.tsx";
import { CitationContext } from "./citation-context.ts";
import { CitationStrip } from "./CitationStrip.tsx";
import { isSensitiveLabel, highestSensitivity } from "./SensitivityBadge.tsx";
import {
  SKILL_STUDIO_PRESETS,
  STUDIO_PRESETS,
  stripStudioPrefix,
  studioBadgeForTitle,
  type StudioPreset,
} from "./studio-presets.ts";
import type { NotebookController } from "./use-notebook.ts";
import styles from "./StudioTab.module.css";

const MarkdownBody = lazy(() =>
  import("../markdown/MarkdownBody.tsx").then((m) => ({
    default: m.MarkdownBody,
  })),
);

export interface StudioTabProps {
  notebook: NotebookController;
  language: "en" | "zh";
  turnRunning: boolean;
  mediaCapabilities?: MediaCapabilities | null | undefined;
  loadSkills?: (() => Promise<InstalledSkill[]>) | undefined;
  onGeneratePreset: (preset: StudioPreset) => void;
  onOpenPodcastStudio?:
    | ((seed?: {
        title?: string;
        script?: string;
        sourceMarkdown?: string;
        sourceCount?: number;
        autoGenerate?: boolean;
      }) => void)
    | undefined;
  onOpenVideoStudio?:
    | ((seed?: {
        title?: string;
        prompt?: string;
        sourceMarkdown?: string;
        sourceCount?: number;
      }) => void)
    | undefined;
  onSelectCitation: (
    citation: CitationRef,
    allCitations?: readonly CitationRef[],
  ) => void;
}

function downloadMarkdown(filename: string, content: string) {
  const safe =
    filename
      .replace(/[^\w\u4e00-\u9fff-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "studio-output";
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safe}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

function presetIcon(id: StudioPreset["id"]) {
  switch (id) {
    case "briefing":
    case "editorial_publication":
      return <BookOpenIcon size={15} />;
    case "pdf_pages":
      return <FileIcon size={15} />;
    case "deep_research":
    case "interactive_website":
      return <GlobeIcon size={15} />;
    case "comparison":
    case "deck_outline":
    case "pptx_deck":
    case "financial_analysis":
      return <LayersIcon size={15} />;
    default:
      return <SparkIcon size={15} />;
  }
}

/**
 * Enterprise Studio tab: one-click structured grounded deliverables (Briefing Doc,
 * Study Guide, FAQ, Timeline, Comparison Matrix, Executive Deck Outline) plus
 * server-persisted Studio Outputs gallery.
 */
export function StudioTab({
  notebook,
  language,
  turnRunning,
  mediaCapabilities,
  loadSkills,
  onGeneratePreset,
  onOpenPodcastStudio,
  onOpenVideoStudio,
  onSelectCitation,
}: StudioTabProps) {
  const t = useUiText();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [audioSeed, setAudioSeed] = useState<{
    title: string;
    markdown: string;
    autoGenerate?: boolean;
    nonce: number;
  } | null>(null);

  const inventory = useSkillsList(Boolean(loadSkills), () =>
    loadSkills ? loadSkills() : Promise.resolve([]),
  );
  const installed = (preset: StudioPreset) =>
    inventory.status === "ready" &&
    inventory.skills.some((skill) => skill.name === preset.skillName);
  const available = SKILL_STUDIO_PRESETS.filter(installed);
  const unavailable = SKILL_STUDIO_PRESETS.filter(
    (preset) => !installed(preset),
  );

  const canGenerate =
    notebook.canWrite &&
    notebook.selectedSourceIds.length > 0 &&
    !turnRunning &&
    !notebook.busy;
  const canRunSkillPreset = (preset: StudioPreset) =>
    notebook.canWrite &&
    !turnRunning &&
    !notebook.busy &&
    (!preset.requiresSources || notebook.selectedSourceIds.length > 0);
  const activeSensitive = isSensitiveLabel(
    highestSensitivity(
      notebook.sources.filter((s) => s.selected && s.status === "ready"),
    ) ?? undefined,
  );

  const studioOutputs: readonly NotebookNoteRecord[] = notebook.notes.filter(
    (note) => studioBadgeForTitle(note.title) !== null,
  );

  const copyMarkdown = (note: NotebookNoteRecord) => {
    void navigator.clipboard?.writeText(note.content_markdown).then(() => {
      setCopiedId(note.id);
      window.setTimeout(
        () => setCopiedId((cur) => (cur === note.id ? null : cur)),
        1800,
      );
    });
  };

  const podcastPreset = SKILL_STUDIO_PRESETS.find(
    (p) => p.id === "podcast_episode",
  );

  return (
    <div className={styles.root}>
      {mediaCapabilities?.tts && (
        <AudioOverviewCard
          notebook={notebook}
          language={language}
          turnRunning={turnRunning}
          mediaCapabilities={mediaCapabilities}
          seedContent={audioSeed}
          podcastSkillAvailable={Boolean(
            podcastPreset && installed(podcastPreset),
          )}
          onRunAgentPodcast={() => {
            if (podcastPreset && installed(podcastPreset))
              onGeneratePreset(podcastPreset);
          }}
          onOpenPodcastStudio={onOpenPodcastStudio}
        />
      )}

      {mediaCapabilities?.video && onOpenVideoStudio ? (
        <section
          className={styles.outputCard}
          aria-label={language === "zh" ? "视频生成工作室" : "Video Studio"}
        >
          <div className={styles.outputHead}>
            <div className={styles.outputTitleGroup}>
              <span className={styles.typeBadge}>MiniMax-H3 · Magi-2</span>
              <strong className={styles.outputTitle}>
                {language === "zh"
                  ? "AI 视频生成（音画同步）"
                  : "AI Video Studio"}
              </strong>
            </div>
            <button
              type="button"
              className={styles.actionButton}
              onClick={() => {
                const firstSelected = notebook.sources.find(
                  (s) => s.selected && s.status === "ready",
                );
                onOpenVideoStudio(
                  firstSelected
                    ? {
                        title: firstSelected.title,
                        prompt:
                          language === "zh"
                            ? `围绕主题《${firstSelected.title}》制作一段电影级视觉演示短片，镜头流畅推进，光影通透，配柔和环境音效。`
                            : `Cinematic visual explainer clip inspired by "${firstSelected.title}", smooth tracking camera, natural lighting, crisp ambient soundscape.`,
                      }
                    : undefined,
                );
              }}
            >
              <SparkIcon size={13} />
              {language === "zh" ? "打开视频工作室" : "Open Video Studio"}
            </button>
          </div>
          <p className={styles.subtitle}>
            {language === "zh"
              ? "通过 OASP 视频网关实时生成 5–15 秒带 32kHz 立体声的电影级 MP4 短片。"
              : "Generate 5–15s synchronized video + 32 kHz stereo audio MP4s via OASP."}
          </p>
        </section>
      ) : null}

      <div className={styles.header}>
        <div className={styles.headingRow}>
          <SparkIcon size={15} className={styles.accentIcon} />
          <strong>{t("Studio outputs")}</strong>
        </div>
        <p className={styles.subtitle}>
          {notebook.selectedSourceIds.length === 0
            ? t(
                "Select at least one source to generate citation-backed deliverables.",
              )
            : t(
                "Generate structured deliverables grounded strictly in {count} active source(s).",
                { count: notebook.selectedSourceIds.length },
              )}
        </p>
      </div>

      <div
        className={styles.presetGrid}
        role="group"
        aria-label={t("Studio deliverables")}
      >
        {STUDIO_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={styles.presetCard}
            disabled={!canGenerate}
            title={
              notebook.selectedSourceIds.length === 0
                ? t("Add or select at least one source first")
                : t(preset.description)
            }
            onClick={() => onGeneratePreset(preset)}
          >
            <span className={styles.presetHead}>
              <span className={styles.presetIcon}>{presetIcon(preset.id)}</span>
              <strong className={styles.presetTitle}>{t(preset.title)}</strong>
            </span>
            <span className={styles.presetDesc}>{t(preset.description)}</span>
          </button>
        ))}
      </div>

      <div className={styles.sectionHeader}>
        <span className={styles.sectionLabel}>
          <LayersIcon size={14} />
          <strong>{t("Octos Skill workflows")}</strong>
        </span>
        <span className={styles.skillModePill}>{t("Sources + tools")}</span>
      </div>
      {activeSensitive ? (
        <p className={styles.skillWarn} role="note">
          <AlertTriangleIcon size={13} />
          {t(
            "Runs in Sources + tools mode — deselect Confidential/Restricted sources before running external web research.",
          )}
        </p>
      ) : null}
      <div
        className={styles.presetGrid}
        role="group"
        aria-label={t("Octos Skill workflows")}
      >
        {available.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={styles.presetCard}
            disabled={!canRunSkillPreset(preset)}
            title={
              preset.requiresSources && notebook.selectedSourceIds.length === 0
                ? t("Add or select at least one source first")
                : t(preset.description)
            }
            onClick={() => onGeneratePreset(preset)}
          >
            <span className={styles.presetHead}>
              <span className={styles.presetIcon}>{presetIcon(preset.id)}</span>
              <strong className={styles.presetTitle}>{t(preset.title)}</strong>
            </span>
            {preset.skillName ? (
              <span className={styles.skillTag}>{preset.skillName}</span>
            ) : null}
            <span className={styles.presetDesc}>{t(preset.description)}</span>
          </button>
        ))}
      </div>

      {inventory.status === "error" ? (
        <p className={styles.subtitle} role="alert">
          {t("Installed skills could not be read.")}
        </p>
      ) : loadSkills && inventory.status !== "ready" ? (
        <p className={styles.subtitle} role="status">
          {t("Loading skills…")}
        </p>
      ) : unavailable.length || !mediaCapabilities?.tts ? (
        <details className={styles.unavailable}>
          <summary>{t("Requires setup")}</summary>
          {!mediaCapabilities?.tts && (
            <p>{t("Audio overview needs speech synthesis on the server.")}</p>
          )}
          {unavailable.map((preset) => (
            <p key={preset.id}>
              {t(preset.title)} ·{" "}
              {t("Requires the {name} skill", {
                name: preset.skillName ?? preset.id,
              })}
            </p>
          ))}
        </details>
      ) : null}

      {turnRunning ? (
        <p className={styles.generating} role="status" aria-live="polite">
          {t("Generating grounded deliverable…")}
        </p>
      ) : null}

      <div className={styles.sectionHeader}>
        <span className={styles.sectionLabel}>
          <StickyNoteIcon size={14} />
          <strong>
            {t("Saved deliverables ({count})", { count: studioOutputs.length })}
          </strong>
        </span>
      </div>

      {studioOutputs.length === 0 ? (
        <p className={styles.empty}>
          {t(
            "Generated deliverables saved from the conversation appear here with verified citations, Markdown export, and one-click promotion back into Sources.",
          )}
        </p>
      ) : (
        <ul className={styles.outputList}>
          {studioOutputs.map((note) => {
            const badge = studioBadgeForTitle(note.title);
            const cleanTitle = stripStudioPrefix(note.title);
            const isOpen = expandedId === note.id;
            const promoted = Boolean(note.promoted_source_id);
            const previewMarkdown = stripDuplicateLeadingHeading(
              note.content_markdown,
              cleanTitle,
            );
            return (
              <li key={note.id} className={styles.outputCard}>
                <div className={styles.outputHead}>
                  <div className={styles.outputTitleGroup}>
                    {badge ? (
                      <span className={styles.typeBadge}>{t(badge)}</span>
                    ) : null}
                    <strong className={styles.outputTitle}>{cleanTitle}</strong>
                  </div>
                  <button
                    type="button"
                    className={styles.subtleButton}
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpandedId((cur) => (cur === note.id ? null : note.id))
                    }
                  >
                    {isOpen ? t("Collapse") : t("Read")}
                  </button>
                </div>

                <CitationContext.Provider
                  value={{
                    citations: note.citations,
                    onSelectCitation: (cite) =>
                      onSelectCitation(cite, note.citations),
                  }}
                >
                  <div
                    className={`${styles.markdownWrap}${isOpen ? "" : ` ${styles.clamped}`}`}
                  >
                    <Suspense
                      fallback={
                        <p className={styles.fallback}>{previewMarkdown}</p>
                      }
                    >
                      <MarkdownBody text={previewMarkdown} />
                    </Suspense>
                  </div>
                </CitationContext.Provider>

                <CitationStrip
                  citations={note.citations}
                  onSelect={(cite, list) => onSelectCitation(cite, list)}
                />

                <div className={styles.outputActions}>
                  {mediaCapabilities?.tts && (
                    <button
                      type="button"
                      className={styles.actionButton}
                      onClick={() => {
                        if (onOpenPodcastStudio) {
                          onOpenPodcastStudio({
                            title: cleanTitle,
                            sourceMarkdown: note.content_markdown,
                            sourceCount: 1,
                          });
                        } else {
                          setAudioSeed({
                            title: cleanTitle,
                            markdown: note.content_markdown,
                            autoGenerate: true,
                            nonce: Date.now(),
                          });
                        }
                      }}
                    >
                      <SparkIcon size={13} />
                      {t("Podcast")}
                    </button>
                  )}
                  {mediaCapabilities?.video && onOpenVideoStudio ? (
                    <button
                      type="button"
                      className={styles.actionButton}
                      onClick={() => {
                        onOpenVideoStudio({
                          title: cleanTitle,
                          sourceMarkdown: note.content_markdown,
                          sourceCount: 1,
                        });
                      }}
                    >
                      <SparkIcon size={13} />
                      {t("Video")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={styles.actionButton}
                    onClick={() => copyMarkdown(note)}
                  >
                    <CopyIcon size={13} />
                    {copiedId === note.id ? t("Copied") : t("Copy")}
                  </button>
                  <button
                    type="button"
                    className={styles.actionButton}
                    onClick={() =>
                      downloadMarkdown(cleanTitle, note.content_markdown)
                    }
                  >
                    <DownloadIcon size={13} />
                    {t("Export .md")}
                  </button>
                  {notebook.canWrite ? (
                    <button
                      type="button"
                      className={styles.actionButton}
                      disabled={notebook.busy}
                      onClick={() => void notebook.promoteNote(note.id)}
                    >
                      {promoted ? t("Re-sync source") : t("Promote to source")}
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function stripDuplicateLeadingHeading(markdown: string, title: string): string {
  const match = /^\s*#{1,3}\s+(.+?)\s*(?:\r?\n|$)/.exec(markdown);
  if (!match?.[1]) return markdown;
  const heading = match[1].trim().toLowerCase();
  const normalizedTitle = title.trim().toLowerCase();
  if (
    heading === normalizedTitle ||
    normalizedTitle.startsWith(heading) ||
    heading.startsWith(normalizedTitle)
  ) {
    return markdown.slice(match[0].length).trimStart();
  }
  return markdown;
}
