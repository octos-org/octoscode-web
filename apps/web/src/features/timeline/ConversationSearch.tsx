import { useEffect, useRef } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./ConversationSearch.module.css";

export interface ConversationSearchProps {
  query: string;
  onQueryChange: (query: string) => void;
  caseSensitive: boolean;
  onCaseSensitiveChange: (value: boolean) => void;
  matchCount: number;
  activeIndex: number;
  onNext: () => void;
  onPrevious: () => void;
  onClose: () => void;
}

/** Search bar UI for the conversation timeline. */
export function ConversationSearch({
  query,
  onQueryChange,
  caseSensitive,
  onCaseSensitiveChange,
  matchCount,
  activeIndex,
  onNext,
  onPrevious,
  onClose,
}: ConversationSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const t = useUiText();

  const noMatches = Boolean(query.trim()) && matchCount === 0;

  // Focus the input when the bar first mounts (⌘F open).
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className={styles.searchBar} role="search">
      <input
        ref={inputRef}
        className={styles.input}
        type="text"
        placeholder={t("Search conversation")}
        value={query}
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.nativeEvent.isComposing ||
            event.nativeEvent.keyCode === 229
          )
            return;
          if (event.key === "Escape") {
            event.preventDefault();
            if (query) onQueryChange("");
            else onClose();
          } else if (event.key === "Enter") {
            event.preventDefault();
            if (event.shiftKey) {
              onPrevious();
            } else {
              onNext();
            }
          }
        }}
        aria-label={t("Search conversation")}
      />
      <button
        type="button"
        className={`${styles.navButton} ${caseSensitive ? styles.toggleOn : ""}`}
        onClick={() => onCaseSensitiveChange(!caseSensitive)}
        aria-pressed={caseSensitive}
        aria-label={t("Match case")}
        title={t("Match case")}
      >
        Aa
      </button>
      <span
        className={`${styles.count} ${noMatches ? styles.noMatch : ""}`}
        aria-live="polite"
        aria-atomic="true"
      >
        {/* No count before a query exists — a bare "0" reads as failure. */}
        {query.trim()
          ? matchCount === 0
            ? t("No matches")
            : `${activeIndex + 1}/${matchCount}`
          : ""}
      </span>
      {noMatches ? (
        <button
          type="button"
          className={styles.clear}
          onClick={() => {
            onQueryChange("");
            inputRef.current?.focus();
          }}
        >
          {t("Clear search")}
        </button>
      ) : (
        <>
          <button
            type="button"
            className={styles.navButton}
            onClick={onPrevious}
            disabled={matchCount === 0}
            aria-label={t("Previous match")}
          >
            ↑
          </button>
          <button
            type="button"
            className={styles.navButton}
            onClick={onNext}
            disabled={matchCount === 0}
            aria-label={t("Next match")}
          >
            ↓
          </button>
        </>
      )}
      <button
        type="button"
        className={styles.closeButton}
        onClick={onClose}
        aria-label={t("Close search")}
      >
        ✕
      </button>
    </div>
  );
}
