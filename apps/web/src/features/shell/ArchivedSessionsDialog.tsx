import { useId, useMemo, useRef, useState } from "react";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { CloseButton } from "../../ui/CloseButton.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import type { ArchivedSession } from "./archived-sessions.ts";
import styles from "./ArchivedSessionsDialog.module.css";

const PAGE = 100;

/** N77: the sessions archived in this browser; search them and bring them back. */
export function ArchivedSessionsDialog({
  sessions,
  onRestore,
  onClose,
}: {
  sessions: readonly ArchivedSession[];
  onRestore: (keys: readonly string[]) => void;
  onClose: () => void;
}) {
  const t = useUiText();
  const titleId = useId();
  const noteId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const [limit, setLimit] = useState(PAGE);
  const needle = query.trim().toLocaleLowerCase();
  const shown = useMemo(
    () =>
      [...sessions]
        .reverse()
        .filter(
          (entry) =>
            !needle ||
            entry.title.toLocaleLowerCase().includes(needle) ||
            entry.workspace.toLocaleLowerCase().includes(needle),
        ),
    [needle, sessions],
  );
  const pickedShown = shown.filter((entry) => picked.has(entry.key));
  const restore = (keys: readonly string[]) => {
    onRestore(keys);
    setPicked((current) => {
      const next = new Set(current);
      for (const key of keys) next.delete(key);
      return next;
    });
    searchRef.current?.focus();
  };
  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.dialog!}
      labelledBy={titleId}
      describedBy={noteId}
      initialFocusRef={searchRef}
      closeOnBackdrop
      onEscape={onClose}
    >
      <header className={styles.header}>
        <h2 id={titleId}>{t("Archived sessions")}</h2>
        <CloseButton label={t("Close archived sessions")} onClick={onClose} />
      </header>
      <p id={noteId} className={styles.note}>
        {t(
          "Archived in this browser only. They stay on the server, and other browsers still list them.",
        )}
      </p>
      <input
        ref={searchRef}
        className={styles.search}
        type="search"
        value={query}
        aria-label={t("Search archived sessions")}
        placeholder={t("Titles and folders")}
        onChange={(event) => setQuery(event.target.value)}
      />
      {shown.length ? (
        <ul className={styles.list}>
          {shown.slice(0, limit).map((entry) => (
            <li key={entry.key}>
              <label className={styles.pick}>
                <input
                  type="checkbox"
                  checked={picked.has(entry.key)}
                  onChange={() =>
                    setPicked((current) => {
                      const next = new Set(current);
                      if (!next.delete(entry.key)) next.add(entry.key);
                      return next;
                    })
                  }
                />
                <span>
                  <strong>{entry.title}</strong>
                  <small>{entry.workspace}</small>
                </span>
              </label>
              <button
                type="button"
                className="button button-sm"
                aria-label={t("Restore {title}", { title: entry.title })}
                onClick={() => restore([entry.key])}
              >
                {t("Restore")}
              </button>
            </li>
          ))}
          {shown.length > limit ? (
            <li>
              <button
                type="button"
                className="button button-sm"
                onClick={() => setLimit(limit + PAGE)}
              >
                {t("Show {count} more", {
                  count: Math.min(shown.length - limit, PAGE),
                })}
              </button>
            </li>
          ) : null}
        </ul>
      ) : (
        <p className={styles.note} role="status">
          {sessions.length
            ? t("No archived sessions match “{query}”.", {
                query: query.trim(),
              })
            : t("Nothing is archived in this browser.")}
        </p>
      )}
      <footer className={styles.footer}>
        <button
          type="button"
          className="button button-sm"
          disabled={!shown.length}
          onClick={() =>
            setPicked(
              (current) =>
                new Set([...current, ...shown.map((entry) => entry.key)]),
            )
          }
        >
          {t("Select all {count}", { count: shown.length })}
        </button>
        <button
          type="button"
          className="button button-sm button-primary"
          disabled={!pickedShown.length}
          onClick={() => restore(pickedShown.map((entry) => entry.key))}
        >
          {pickedShown.length
            ? t("Restore {count}", { count: pickedShown.length })
            : t("Restore")}
        </button>
      </footer>
    </ModalSurface>
  );
}
