import type { CitationRef } from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./CitationChip.module.css";

interface CitationChipProps {
  citation: CitationRef;
  onSelect?: ((citation: CitationRef) => void) | undefined;
}

/** Inline `[N]` citation badge showing source metadata on hover and opening verification on click. */
export function CitationChip({ citation, onSelect }: CitationChipProps) {
  const t = useUiText();
  const location =
    citation.page !== undefined
      ? t("p. {page}", { page: citation.page })
      : citation.line_start !== undefined
        ? t("line {line}", { line: citation.line_start })
        : "";
  const tooltip = [
    `[${citation.index}] ${citation.source_title}${location ? ` (${location})` : ""}`,
    citation.quote,
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <button
      type="button"
      className={styles.chip}
      title={tooltip}
      aria-label={t("Open citation {index}: {title}", {
        index: citation.index,
        title: citation.source_title,
      })}
      onClick={() => onSelect?.(citation)}
    >
      {citation.index}
    </button>
  );
}
