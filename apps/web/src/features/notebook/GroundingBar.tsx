import type {
  GroundingMode,
  NotebookSourceRecord,
} from "@octos-org/octoscode-client/protocol";
import {
  AlertTriangleIcon,
  BookOpenIcon,
  LayersIcon,
  ShieldIcon,
  SparkIcon,
  StickyNoteIcon,
} from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  SensitivityBadge,
  highestSensitivity,
  isSensitiveLabel,
} from "./SensitivityBadge.tsx";
import styles from "./GroundingBar.module.css";

interface GroundingBarProps {
  mode: GroundingMode;
  sources: readonly NotebookSourceRecord[];
  selectedCount: number;
  totalCount: number;
  noteCount: number;
  modelLocality?: "local_oasp" | "cloud" | null | undefined;
  modelProviderLabel?: string | undefined;
  onModeChange: (mode: GroundingMode) => void;
  onOpenSources: () => void;
  onOpenNotes: () => void;
  onOpenStudio?: (() => void) | undefined;
  onToggleGuide?: (() => void) | undefined;
  guideOpen?: boolean | undefined;
  onDeselectSensitive?: (() => void) | undefined;
}

/**
 * Composer-adjacent grounding & governance control for Notebook sessions:
 * toggles `strict_sources` / `hybrid` / `open`, warns on 0-source strict traps,
 * displays highest active sensitivity + model locality, and enforces egress guardrails.
 */
export function GroundingBar({
  mode,
  sources,
  selectedCount,
  totalCount,
  noteCount,
  modelLocality,
  modelProviderLabel,
  onModeChange,
  onOpenSources,
  onOpenNotes,
  onOpenStudio,
  onToggleGuide,
  guideOpen = false,
  onDeselectSensitive,
}: GroundingBarProps) {
  const t = useUiText();
  const activeSources = sources.filter(
    (s) => s.selected && s.status === "ready",
  );
  const topSensitivity = highestSensitivity(activeSources);
  const sensitiveActive = isSensitiveLabel(topSensitivity ?? undefined);
  const zeroSourceStrict = mode === "strict_sources" && selectedCount === 0;
  const egressRisk =
    sensitiveActive && (mode !== "strict_sources" || modelLocality === "cloud");

  return (
    <div
      className={styles.wrap}
      role="region"
      aria-label={t("Notebook grounding")}
    >
      <div className={styles.bar}>
        <div
          className={styles.modes}
          role="group"
          aria-label={t("Grounding mode")}
        >
          <button
            type="button"
            className={styles.modeButton}
            aria-pressed={mode === "strict_sources"}
            onClick={() => onModeChange("strict_sources")}
          >
            <ShieldIcon size={13} />
            {t("Sources only")}
          </button>
          <button
            type="button"
            className={styles.modeButton}
            aria-pressed={mode === "hybrid"}
            onClick={() => onModeChange("hybrid")}
          >
            <LayersIcon size={13} />
            {t("Sources + tools")}
          </button>
          <button
            type="button"
            className={styles.modeButton}
            aria-pressed={mode === "open"}
            onClick={() => onModeChange("open")}
          >
            {t("Standard")}
          </button>
        </div>

        <div className={styles.meta}>
          {topSensitivity ? (
            <SensitivityBadge label={topSensitivity} compact />
          ) : null}
          {sensitiveActive && modelLocality ? (
            <span
              className={
                modelLocality === "local_oasp"
                  ? styles.localityLocal
                  : styles.localityCloud
              }
            >
              {modelLocality === "local_oasp"
                ? t("Local / OASP route")
                : t("Cloud route: {provider}", {
                    provider: modelProviderLabel || t("External"),
                  })}
            </span>
          ) : null}
          <button
            type="button"
            className={styles.linkButton}
            onClick={onOpenSources}
          >
            <BookOpenIcon size={13} />
            {t("{selected} of {total} sources active", {
              selected: selectedCount,
              total: totalCount,
            })}
          </button>
          {onOpenStudio ? (
            <button
              type="button"
              className={styles.linkButton}
              onClick={onOpenStudio}
            >
              <SparkIcon size={13} />
              {t("Studio")}
            </button>
          ) : null}
          {onToggleGuide ? (
            <button
              type="button"
              className={styles.linkButton}
              aria-pressed={guideOpen}
              onClick={onToggleGuide}
            >
              <BookOpenIcon size={13} />
              {t("Guide")}
            </button>
          ) : null}
          <button
            type="button"
            className={styles.linkButton}
            onClick={onOpenNotes}
          >
            <StickyNoteIcon size={13} />
            {t("Notes ({count})", { count: noteCount })}
          </button>
        </div>
      </div>

      {zeroSourceStrict ? (
        <div className={styles.warnBanner} role="status">
          <span className={styles.warnCopy}>
            <AlertTriangleIcon size={14} />
            {t(
              "No active sources — add or select a source, or switch to Standard.",
            )}
          </span>
          <div className={styles.warnActions}>
            <button
              type="button"
              className={styles.warnBtn}
              onClick={onOpenSources}
            >
              {t("Add sources")}
            </button>
            <button
              type="button"
              className={styles.warnBtn}
              onClick={() => onModeChange("open")}
            >
              {t("Switch to Standard")}
            </button>
          </div>
        </div>
      ) : null}

      {egressRisk ? (
        <div className={styles.warnBanner} role="status">
          <span className={styles.warnCopy}>
            <AlertTriangleIcon size={14} />
            {modelLocality === "cloud"
              ? t(
                  "{level} sources are active on an external cloud route. Use a local/OASP route or deselect sensitive sources.",
                  { level: t(topSensitivity!) },
                )
              : t(
                  "{level} sources are active — external tools or open generation may expose source context.",
                  { level: t(topSensitivity!) },
                )}
          </span>
          <div className={styles.warnActions}>
            {mode !== "strict_sources" ? (
              <button
                type="button"
                className={styles.warnBtn}
                onClick={() => onModeChange("strict_sources")}
              >
                {t("Switch to Sources only")}
              </button>
            ) : null}
            {onDeselectSensitive ? (
              <button
                type="button"
                className={styles.warnBtn}
                onClick={onDeselectSensitive}
              >
                {t("Deselect sensitive sources")}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
