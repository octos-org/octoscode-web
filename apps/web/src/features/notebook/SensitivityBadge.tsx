import type { NotebookSourceRecord } from "@octos-org/octoscode-client/protocol";
import { AlertTriangleIcon, LockIcon, ShieldIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./SensitivityBadge.module.css";

export const SENSITIVITY_LEVELS = [
  "Public",
  "Internal",
  "Confidential",
  "Restricted",
] as const;

export type SensitivityLevel = (typeof SENSITIVITY_LEVELS)[number];

const LEVEL_RANK: Record<string, number> = {
  public: 1,
  internal: 2,
  confidential: 3,
  restricted: 4,
};

export function normalizeSensitivity(
  label: string | undefined,
): SensitivityLevel | null {
  const key = label?.trim().toLowerCase();
  if (key === "public") return "Public";
  if (key === "internal") return "Internal";
  if (key === "confidential") return "Confidential";
  if (key === "restricted") return "Restricted";
  return null;
}

export function isSensitiveLabel(label: string | undefined): boolean {
  const level = normalizeSensitivity(label);
  return level === "Confidential" || level === "Restricted";
}

export function highestSensitivity(
  sources: readonly NotebookSourceRecord[],
): SensitivityLevel | null {
  let top: SensitivityLevel | null = null;
  let topRank = 0;
  for (const source of sources) {
    const level = normalizeSensitivity(source.sensitivity_label);
    if (!level) continue;
    const rank = LEVEL_RANK[level.toLowerCase()] ?? 0;
    if (rank > topRank) {
      topRank = rank;
      top = level;
    }
  }
  return top;
}

export function SensitivityBadge({
  label,
  compact = false,
}: {
  label: string | undefined;
  compact?: boolean;
}) {
  const t = useUiText();
  const level = normalizeSensitivity(label);
  const raw = label?.trim();
  if (!raw) return null;

  const toneClass =
    level === "Restricted"
      ? styles.restricted
      : level === "Confidential"
        ? styles.confidential
        : level === "Internal"
          ? styles.internal
          : styles.public;

  const translated = level ? t(level) : raw;

  return (
    <span
      className={`${styles.badge} ${toneClass}${compact ? ` ${styles.compact}` : ""}`}
      title={t("Sensitivity: {level}", { level: translated })}
    >
      {level === "Restricted" ? (
        <AlertTriangleIcon size={12} />
      ) : level === "Confidential" ? (
        <LockIcon size={12} />
      ) : (
        <ShieldIcon size={12} />
      )}
      <span>{translated}</span>
    </span>
  );
}
