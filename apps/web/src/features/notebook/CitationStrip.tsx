import type { CitationRef } from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./CitationStrip.module.css";

interface CitationStripProps {
  citations: readonly CitationRef[];
  onSelect?: ((citation: CitationRef) => void) | undefined;
}

/** Compact clickable reference strip shown under a grounded assistant reply. */
export function CitationStrip({ citations, onSelect }: CitationStripProps) {
  const t = useUiText();
  if (!citations.length) return null;
  return (
    <div className={styles.strip} role="list" aria-label={t("Citations")}>
      {citations.map((citation) => {
        const loc =
          citation.page !== undefined
            ? t("p. {page}", { page: citation.page })
            : citation.line_start !== undefined
              ? t("line {line}", { line: citation.line_start })
              : null;
        return (
          <button
            key={`${citation.index}-${citation.chunk_id}`}
            type="button"
            role="listitem"
            className={styles.pill}
            title={citation.quote}
            onClick={() => onSelect?.(citation)}
          >
            <span className={styles.index}>{citation.index}</span>
            <span className={styles.title}>{citation.source_title}</span>
            {loc ? <span className={styles.loc}>{loc}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
