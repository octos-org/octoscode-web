import type { GroundingMode } from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./GroundingBar.module.css";

interface GroundingBarProps {
  mode: GroundingMode;
  selectedCount: number;
  totalCount: number;
  noteCount: number;
  onModeChange: (mode: GroundingMode) => void;
  onOpenSources: () => void;
  onOpenNotes: () => void;
}

/**
 * Composer-adjacent grounding control for Notebook sessions: toggles fail-closed
 * `strict_sources` vs `hybrid` vs `open` and shows active source/note counts.
 */
export function GroundingBar({
  mode,
  selectedCount,
  totalCount,
  noteCount,
  onModeChange,
  onOpenSources,
  onOpenNotes,
}: GroundingBarProps) {
  const t = useUiText();
  return (
    <div
      className={styles.bar}
      role="region"
      aria-label={t("Notebook grounding")}
    >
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
          {t("Sources only")}
        </button>
        <button
          type="button"
          className={styles.modeButton}
          aria-pressed={mode === "hybrid"}
          onClick={() => onModeChange("hybrid")}
        >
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
        <button
          type="button"
          className={styles.linkButton}
          onClick={onOpenSources}
        >
          {t("{selected} of {total} sources active", {
            selected: selectedCount,
            total: totalCount,
          })}
        </button>
        <button
          type="button"
          className={styles.linkButton}
          onClick={onOpenNotes}
        >
          {t("Notes ({count})", { count: noteCount })}
        </button>
      </div>
    </div>
  );
}
