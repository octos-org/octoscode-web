import type { CitationRef } from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./CitationStrip.module.css";

interface CitationStripProps {
  citations: readonly CitationRef[];
  onSelect?:
    | ((citation: CitationRef, allCitations: readonly CitationRef[]) => void)
    | undefined;
}

/** Semantic clickable reference strip shown under a grounded assistant reply or note. */
export function CitationStrip({ citations, onSelect }: CitationStripProps) {
  const t = useUiText();
  if (!citations.length) return null;
  return (
    <ul className={styles.strip} aria-label={t("Citations")}>
      {citations.map((citation) => {
        const loc =
          citation.page !== undefined
            ? t("p. {page}", { page: citation.page })
            : citation.line_start !== undefined
              ? t("Line {line}", { line: citation.line_start })
              : null;
        return (
          <li
            key={`${citation.index}-${citation.chunk_id}`}
            className={styles.item}
          >
            <button
              type="button"
              className={styles.pill}
              aria-label={t("Open citation {index}: {title}", {
                index: citation.index,
                title: citation.source_title,
              })}
              onClick={() => onSelect?.(citation, citations)}
            >
              <span className={styles.index}>{citation.index}</span>
              <span className={styles.title}>{citation.source_title}</span>
              {loc ? <span className={styles.loc}>{loc}</span> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
