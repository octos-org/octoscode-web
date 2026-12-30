import { useRef, useState } from "react";
import { useOutsideDismiss } from "../product-controls/SessionControlBar.tsx";
import type {
  GroundingMode,
  NotebookSourceRecord,
} from "@octos-org/octospace-client/protocol";
import {
  AlertTriangleIcon,
  BookOpenIcon,
  CheckIcon,
  ChevronDownIcon,
  FileIcon,
  GlobeIcon,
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
  composingResearch?: boolean;
  onResearch?: (() => void) | undefined;
  onOpenSources: () => void;
  onOpenNotes: () => void;
  onOpenStudio?: (() => void) | undefined;
  onToggleGuide?: (() => void) | undefined;
  guideOpen?: boolean | undefined;
  onDeselectSensitive?: (() => void) | undefined;
  selectedSkills?: readonly string[] | undefined;
  onRemoveSkills?: (() => void) | undefined;
  readOnlyPermission?: boolean | undefined;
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
  composingResearch = false,
  onResearch,
  onOpenSources,
  onOpenNotes,
  onOpenStudio,
  onToggleGuide,
  guideOpen = false,
  onDeselectSensitive,
  selectedSkills = [],
  onRemoveSkills,
  readOnlyPermission = false,
}: GroundingBarProps) {
  const t = useUiText();
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useOutsideDismiss(menuOpen, rootRef, () => setMenuOpen(false));
  const options = {
    hybrid: {
      label: t("Sources + tools"),
      Icon: LayersIcon,
      description: t("Use selected sources and permitted tools."),
    },
    open: {
      label: t("Standard"),
      Icon: SparkIcon,
      description: t("Chat without including Notebook sources."),
    },
    strict_sources: {
      label: t("Sources only"),
      Icon: ShieldIcon,
      description: t("Answer from the selected sources."),
    },
  };
  const active = options[mode];
  const sourceSummary = t("{selected} of {total} sources active", {
    selected: selectedCount,
    total: totalCount,
  });
  const notesSummary = t("Notes ({count})", { count: noteCount });
  const closeMenu = () => {
    setMenuOpen(false);
    buttonRef.current?.focus();
  };
  const activeSources = sources.filter(
    (s) => s.selected && s.status === "ready",
  );
  const topSensitivity = highestSensitivity(activeSources);
  const sensitiveActive = isSensitiveLabel(topSensitivity ?? undefined);
  const zeroSourceStrict = mode === "strict_sources" && selectedCount === 0;
  const strictSkillConflict =
    mode === "strict_sources" && selectedSkills.length > 0;
  const readOnlySkillConflict =
    readOnlyPermission && (composingResearch || selectedSkills.length > 0);
  const egressRisk =
    sensitiveActive && (mode !== "strict_sources" || modelLocality === "cloud");

  return (
    <div
      className={styles.wrap}
      role="region"
      aria-label={t("Notebook grounding")}
    >
      <div className={styles.bar}>
        <div className={styles.modes}>
          <div
            ref={rootRef}
            className={styles.modePicker}
            onKeyDown={(event) => {
              if (event.key === "Escape" && menuOpen) {
                event.preventDefault();
                event.stopPropagation();
                closeMenu();
              }
            }}
          >
            <button
              type="button"
              ref={buttonRef}
              className={`${styles.modeButton} ${styles.modeIconButton}`}
              aria-expanded={menuOpen}
              aria-label={active.label}
              data-tip={`${active.label} · ${active.description}`}
              data-tip-side="top"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <active.Icon size={15} />
              <ChevronDownIcon size={11} />
            </button>
            {menuOpen && (
              <div
                className={styles.modeMenu}
                role="group"
                aria-label={t("Grounding mode")}
              >
                {(Object.keys(options) as GroundingMode[]).map((value) => {
                  const { Icon, label, description } = options[value];
                  return (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={mode === value && !composingResearch}
                      onClick={() => {
                        onModeChange(value);
                        closeMenu();
                      }}
                    >
                      <Icon size={16} />
                      <span>
                        {label}
                        <small>{description}</small>
                      </span>
                      {mode === value && !composingResearch && (
                        <CheckIcon size={16} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          {onResearch ? (
            <button
              type="button"
              className={`${styles.modeButton} ${styles.iconOnlyButton}`}
              aria-pressed={composingResearch}
              aria-label={t("Deep Research")}
              data-tip={`${t("Deep Research")} · ${t(
                "Research the web and any selected sources. Ask for a report or an editable PPTX.",
              )}`}
              data-tip-side="top"
              onClick={
                composingResearch ? () => onModeChange("hybrid") : onResearch
              }
            >
              <GlobeIcon size={15} />
            </button>
          ) : null}
        </div>
        <div className={styles.meta}>
          <button
            type="button"
            className={styles.linkButton}
            onClick={onOpenSources}
            data-tip={sourceSummary}
            data-tip-side="top"
            aria-label={sourceSummary}
          >
            <FileIcon size={15} />
            <span className={styles.countTag}>
              {selectedCount}/{totalCount}
            </span>
          </button>
          {onOpenStudio && (
            <button
              type="button"
              className={`${styles.linkButton} ${styles.iconOnlyButton}`}
              data-tip={t("Studio")}
              data-tip-side="top"
              aria-label={t("Studio")}
              onClick={onOpenStudio}
            >
              <SparkIcon size={15} />
            </button>
          )}
          {onToggleGuide && (
            <button
              type="button"
              className={`${styles.linkButton} ${styles.iconOnlyButton}`}
              data-tip={t("Guide")}
              data-tip-side="top"
              aria-label={t("Guide")}
              aria-pressed={guideOpen}
              onClick={onToggleGuide}
            >
              <BookOpenIcon size={15} />
            </button>
          )}
          <button
            type="button"
            className={`${styles.linkButton} ${noteCount === 0 ? styles.iconOnlyButton : ""}`}
            onClick={onOpenNotes}
            data-tip={notesSummary}
            data-tip-side="top"
            aria-label={notesSummary}
          >
            <StickyNoteIcon size={15} />
            {noteCount > 0 ? (
              <span className={styles.countTag}>{noteCount}</span>
            ) : null}
          </button>
        </div>
      </div>
      {topSensitivity && (
        <div className={styles.sensitivity}>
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
        </div>
      )}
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

      {strictSkillConflict ? (
        <div className={styles.warnBanner} role="status">
          <span className={styles.warnCopy}>
            <AlertTriangleIcon size={14} />
            {t(
              "Sources only disables tools and skills ({skills} cannot load). Switch to Sources + tools or Standard to run this skill.",
              { skills: selectedSkills.join(", ") },
            )}
          </span>
          <div className={styles.warnActions}>
            <button
              type="button"
              className={styles.warnBtn}
              onClick={() => onModeChange("hybrid")}
            >
              {t("Switch to Sources + tools")}
            </button>
            <button
              type="button"
              className={styles.warnBtn}
              onClick={() => onModeChange("open")}
            >
              {t("Switch to Standard")}
            </button>
            {onRemoveSkills ? (
              <button
                type="button"
                className={styles.warnBtn}
                onClick={onRemoveSkills}
              >
                {t("Remove skills")}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {readOnlySkillConflict ? (
        <div className={styles.warnBanner} role="status">
          <span className={styles.warnCopy}>
            <AlertTriangleIcon size={14} />
            {t(
              "Read-only permission disables writing files and skill workflows. Switch permission to Sandbox or Full to save reports or PPTX files.",
            )}
          </span>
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
