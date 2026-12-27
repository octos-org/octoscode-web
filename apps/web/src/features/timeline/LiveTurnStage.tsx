import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BookOpenIcon,
  CheckIcon,
  ChevronDownIcon,
  FileIcon,
  GlobeIcon,
  PencilIcon,
  SearchIcon,
  SkillsIcon,
  SparkIcon,
} from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import type { TimelineEntry } from "./entry-model.ts";
import {
  buildTurnStageModel,
  type StageArchetype,
  type StageEntity,
  type StageEntityKind,
} from "./live-stage.ts";
import styles from "./LiveTurnStage.module.css";

interface LiveTurnStageProps {
  id: string;
  turnId: string;
  all: readonly TimelineEntry[];
  failedTurn: boolean;
  recovered: ReadonlySet<string>;
  turnEnded: boolean;
  hasAssistantProse: boolean;
  showThinking: boolean;
  detailsOpen: boolean;
  onToggleDetails: (open: boolean) => void;
  onInspectEntry: (entryId: string) => void;
  workspaceRoot?: string | undefined;
  /** Optional chat label (e.g. Activity) shown when settled. */
  label?: string | undefined;
  /** Underlying full tool + reasoning inspector blocks rendered when details are expanded. */
  children: ReactNode;
}

const LIVE_CHIP_LIMIT = 8;
const SETTLED_CHIP_LIMIT = 4;
const WHISPER_THROTTLE_MS = 750;

function ArchetypeIcon({
  archetype,
  size = 14,
}: {
  archetype: StageArchetype;
  size?: number;
}) {
  switch (archetype) {
    case "search":
      return <SearchIcon size={size} />;
    case "retrieve":
      return <BookOpenIcon size={size} />;
    case "read":
      return <GlobeIcon size={size} />;
    case "build":
      return <PencilIcon size={size} />;
    case "orchestrate":
      return <SkillsIcon size={size} />;
    case "synthesize":
      return <SparkIcon size={size} />;
    default:
      return <SparkIcon size={size} />;
  }
}

function EntityIcon({ kind }: { kind: StageEntityKind }) {
  switch (kind) {
    case "web":
      return <GlobeIcon size={12} />;
    case "source":
      return <BookOpenIcon size={12} />;
    case "file":
      return <FileIcon size={12} />;
  }
}

export function LiveTurnStage({
  id,
  turnId,
  all,
  failedTurn,
  recovered,
  turnEnded,
  hasAssistantProse,
  showThinking,
  detailsOpen,
  onToggleDetails,
  onInspectEntry,
  workspaceRoot,
  label,
  children,
}: LiveTurnStageProps) {
  const t = useUiText();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [showAllEntities, setShowAllEntities] = useState(false);

  const model = useMemo(
    () =>
      buildTurnStageModel({
        entries: all,
        recovered,
        turnEnded,
        hasAssistantProse,
        nowMs,
        workspaceRoot,
      }),
    [all, recovered, turnEnded, hasAssistantProse, nowMs, workspaceRoot],
  );

  // Tick elapsed counter cleanly at 1Hz only while this turn is live.
  useEffect(() => {
    if (!model.isLive || model.startedAtMs === undefined) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [model.isLive, model.startedAtMs]);

  // Throttle live Thought Whisper updates so fast 80 tok/s reasoning streams
  // read gracefully without visual jitter.
  const [displayedWhisper, setDisplayedWhisper] = useState<string | null>(
    model.thoughtWhisper,
  );
  const lastWhisperAtRef = useRef(0);
  useEffect(() => {
    const next = model.thoughtWhisper;
    if (!next) {
      setDisplayedWhisper(null);
      return;
    }
    const elapsed = Date.now() - lastWhisperAtRef.current;
    if (elapsed >= WHISPER_THROTTLE_MS || !displayedWhisper) {
      lastWhisperAtRef.current = Date.now();
      setDisplayedWhisper(next);
      return;
    }
    const timer = window.setTimeout(() => {
      lastWhisperAtRef.current = Date.now();
      setDisplayedWhisper(next);
    }, WHISPER_THROTTLE_MS - elapsed);
    return () => window.clearTimeout(timer);
  }, [model.thoughtWhisper, displayedWhisper]);

  const showLiveBody = model.isLive && !model.hasAssistantProse;
  const chipLimit = showAllEntities
    ? model.entities.length
    : showLiveBody
      ? LIVE_CHIP_LIMIT
      : SETTLED_CHIP_LIMIT;
  const visibleEntities = model.entities.slice(0, chipLimit);
  const hiddenEntityCount = Math.max(
    0,
    model.entities.length - visibleEntities.length,
  );
  const selectedEntity: StageEntity | undefined = selectedEntityId
    ? model.entities.find((e) => e.id === selectedEntityId)
    : undefined;

  const formatDuration = (seconds: number): string => {
    if (seconds < 60) return t("{seconds} s", { seconds });
    const minutes = Math.floor(seconds / 60);
    const rem = seconds % 60;
    return t("{minutes}m {seconds}s", { minutes, seconds: rem });
  };

  const headlineText =
    !showLiveBody && label
      ? label
      : t(model.headline.key, model.headline.params);

  const sourceTotal = model.webEntityCount + model.sourceEntityCount;
  const entityCounter =
    sourceTotal > 0
      ? sourceTotal === 1
        ? t("1 source")
        : t("{count} sources", { count: sourceTotal })
      : model.fileEntityCount > 0
        ? model.fileEntityCount === 1
          ? t("1 file")
          : t("{count} files", { count: model.fileEntityCount })
        : null;

  const stepsCounter =
    model.totalToolCount > 0
      ? model.totalToolCount === 1
        ? t("1 step")
        : t("{count} steps", { count: model.totalToolCount })
      : null;

  const failureCount = failedTurn
    ? model.failedCount + model.retriedCount
    : model.failedCount;

  const showStepsCounter =
    Boolean(stepsCounter) && (showLiveBody || Boolean(label));

  return (
    <section
      className={styles.stage}
      data-step-group={id}
      data-timeline-entry={id}
      data-turn-id={turnId}
      data-live={showLiveBody ? "true" : "false"}
      aria-label={t("Turn activity")}
    >
      <div className={styles.header}>
        <span className={styles.badge} aria-hidden="true">
          {showLiveBody ? (
            <>
              <ArchetypeIcon archetype={model.activeArchetype} size={14} />
              <span className={styles.liveDot} />
            </>
          ) : (
            <CheckIcon size={14} />
          )}
        </span>

        <div className={styles.headerMain}>
          <span
            className={styles.headline}
            aria-live={showLiveBody ? "polite" : undefined}
          >
            {headlineText}
          </span>
          <span className={styles.counters}>
            {entityCounter ? <span>{entityCounter}</span> : null}
            {entityCounter && showStepsCounter ? (
              <span className={styles.counterDot} aria-hidden="true">
                ·
              </span>
            ) : null}
            {showStepsCounter ? <span>{stepsCounter}</span> : null}
            {model.elapsedSeconds !== undefined && model.elapsedSeconds > 0 ? (
              <>
                {entityCounter || showStepsCounter ? (
                  <span className={styles.counterDot} aria-hidden="true">
                    ·
                  </span>
                ) : null}
                <span>{formatDuration(model.elapsedSeconds)}</span>
              </>
            ) : null}
          </span>
          {!failedTurn && model.retriedCount > 0 ? (
            <span className={styles.statusNote}>
              {t(
                model.retriedCount === 1
                  ? "1 failed step repeated successfully"
                  : "{count} failed steps repeated successfully",
                { count: model.retriedCount },
              )}
            </span>
          ) : null}
          {failureCount > 0 ? (
            <span className={styles.statusNote} data-tone="error">
              {t(
                failureCount === 1 ? "1 step failed" : "{count} steps failed",
                { count: failureCount },
              )}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          className={styles.detailsToggle}
          aria-expanded={detailsOpen}
          onClick={() => onToggleDetails(!detailsOpen)}
        >
          <span>{detailsOpen ? t("Hide steps") : t("Details")}</span>
          <ChevronDownIcon size={13} className={styles.chevron} />
        </button>
      </div>

      {showLiveBody && model.visibleSteps.length > 0 ? (
        <div
          className={styles.liveRail}
          role="list"
          aria-label={t("Active steps")}
        >
          {model.hiddenOlderCount > 0 ? (
            <button
              type="button"
              className={styles.olderNote}
              onClick={() => onToggleDetails(true)}
            >
              {t("+{count} earlier steps", { count: model.hiddenOlderCount })}
            </button>
          ) : null}
          {model.visibleSteps.map((step) => (
            <button
              key={step.id}
              type="button"
              role="listitem"
              className={styles.stepRow}
              data-status={step.status}
              data-retried={step.retried ? "true" : undefined}
              onClick={() => onInspectEntry(step.id)}
            >
              <span className={styles.stepIcon} aria-hidden="true">
                {step.status === "complete" ? (
                  <CheckIcon size={13} />
                ) : (
                  <ArchetypeIcon archetype={step.archetype} size={13} />
                )}
              </span>
              <span className={styles.stepVerb}>{t(step.verbKey)}</span>
              <span className={styles.stepTarget}>{step.target}</span>
              {step.detail ? (
                <span className={styles.stepDetail}>{step.detail}</span>
              ) : null}
              {step.metric ? (
                <span className={styles.stepMetric}>
                  {t(step.metric.key, step.metric.params)}
                </span>
              ) : null}
              {step.status === "running" ? (
                <span className={styles.stepRunningPill} aria-hidden="true" />
              ) : step.durationSec !== undefined && step.durationSec > 0 ? (
                <span className={styles.stepDuration}>
                  {formatDuration(step.durationSec)}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}

      {visibleEntities.length > 0 ? (
        <div
          className={styles.shelf}
          role="group"
          aria-label={t("Discovered sources")}
        >
          {showLiveBody ? (
            <span className={styles.shelfLabel}>{t("Sources")}</span>
          ) : null}
          {visibleEntities.map((entity) => (
            <button
              key={entity.id}
              type="button"
              className={styles.entityChip}
              data-state={entity.state}
              aria-pressed={selectedEntityId === entity.id}
              title={entity.title}
              onClick={() =>
                setSelectedEntityId((prev) =>
                  prev === entity.id ? null : entity.id,
                )
              }
            >
              <span className={styles.entityStateDot} aria-hidden="true" />
              <EntityIcon kind={entity.kind} />
              <span className={styles.entityText}>{entity.label}</span>
            </button>
          ))}
          {hiddenEntityCount > 0 ? (
            <button
              type="button"
              className={styles.moreChip}
              onClick={() => setShowAllEntities(true)}
            >
              {t("+{count} more", { count: hiddenEntityCount })}
            </button>
          ) : showAllEntities &&
            model.entities.length >
              (showLiveBody ? LIVE_CHIP_LIMIT : SETTLED_CHIP_LIMIT) ? (
            <button
              type="button"
              className={styles.moreChip}
              onClick={() => setShowAllEntities(false)}
            >
              {t("Show less")}
            </button>
          ) : null}
        </div>
      ) : null}

      {selectedEntity ? (
        <div
          className={styles.previewCard}
          role="region"
          aria-label={t("Source preview")}
        >
          <div className={styles.previewHead}>
            <span className={styles.previewTitle}>{selectedEntity.title}</span>
            <button
              type="button"
              className={styles.previewClose}
              aria-label={t("Close preview")}
              onClick={() => setSelectedEntityId(null)}
            >
              ×
            </button>
          </div>
          {selectedEntity.snippet ? (
            <p className={styles.previewSnippet}>{selectedEntity.snippet}</p>
          ) : null}
          <div className={styles.previewActions}>
            <span className={styles.previewState}>
              {selectedEntity.state === "verified"
                ? t("Read & verified")
                : selectedEntity.state === "reading"
                  ? t("Reading now")
                  : t("Found in search")}
            </span>
            {selectedEntity.url ? (
              <a
                className={styles.previewLink}
                href={selectedEntity.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Open source")}
              </a>
            ) : null}
            <button
              type="button"
              className={styles.previewAction}
              onClick={() => onInspectEntry(selectedEntity.entryId)}
            >
              {t("Inspect step")}
            </button>
          </div>
        </div>
      ) : null}

      {showLiveBody && showThinking && displayedWhisper ? (
        <div className={styles.whisper}>
          <SparkIcon size={13} className={styles.whisperIcon} />
          <p key={displayedWhisper} className={styles.whisperText}>
            {displayedWhisper}
          </p>
        </div>
      ) : null}

      {detailsOpen ? (
        <div className={styles.detailsBody}>{children}</div>
      ) : null}
    </section>
  );
}
