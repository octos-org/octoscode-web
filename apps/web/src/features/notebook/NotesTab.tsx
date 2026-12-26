import { useState } from "react";
import type {
  CitationRef,
  NotebookNoteRecord,
} from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import { CitationStrip } from "./CitationStrip.tsx";
import type { NotebookController } from "./use-notebook.ts";
import styles from "./NotesTab.module.css";

interface NotesTabProps {
  notebook: NotebookController;
  onSelectCitation: (citation: CitationRef) => void;
}

/** Notes panel tab: create, edit, review citations, and promote notes into indexed sources. */
export function NotesTab({ notebook, onSelectCitation }: NotesTabProps) {
  const t = useUiText();
  const [editing, setEditing] = useState<{
    noteId?: string;
    title: string;
    content: string;
    citations: readonly CitationRef[];
  } | null>(null);

  const startNew = () => setEditing({ title: "", content: "", citations: [] });

  const startEdit = (note: NotebookNoteRecord) =>
    setEditing({
      noteId: note.id,
      title: note.title,
      content: note.content_markdown,
      citations: note.citations,
    });

  const submit = async () => {
    if (!editing || !editing.content.trim()) return;
    await notebook.saveNote({
      ...(editing.noteId ? { noteId: editing.noteId } : {}),
      title: editing.title,
      contentMarkdown: editing.content,
      citations: editing.citations,
    });
    setEditing(null);
  };

  return (
    <div className={styles.root}>
      {notebook.error ? (
        <div className={styles.errorBanner} role="alert">
          <span>{notebook.error}</span>
          <button type="button" onClick={notebook.dismissError}>
            {t("Dismiss")}
          </button>
        </div>
      ) : null}

      <div className={styles.toolbar}>
        <strong>
          {t("Notes ({count})", { count: notebook.notes.length })}
        </strong>
        {notebook.canWrite ? (
          <button
            type="button"
            className={styles.primaryButton}
            disabled={notebook.busy}
            onClick={startNew}
          >
            {t("New note")}
          </button>
        ) : null}
      </div>

      {editing ? (
        <div className={styles.editor}>
          <input
            type="text"
            className={styles.input}
            placeholder={t("Note title")}
            value={editing.title}
            onChange={(event) =>
              setEditing({ ...editing, title: event.target.value })
            }
          />
          <textarea
            className={styles.textarea}
            rows={6}
            placeholder={t("Write Markdown notes…")}
            value={editing.content}
            onChange={(event) =>
              setEditing({ ...editing, content: event.target.value })
            }
          />
          <div className={styles.editorActions}>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={notebook.busy || !editing.content.trim()}
              onClick={() => void submit()}
            >
              {t("Save note")}
            </button>
            <button
              type="button"
              className={styles.actionButton}
              onClick={() => setEditing(null)}
            >
              {t("Cancel")}
            </button>
          </div>
        </div>
      ) : null}

      {notebook.notes.length === 0 && !editing ? (
        <p className={styles.empty}>
          {t(
            "Save grounded answers from the conversation or write research notes here, then promote any note into a searchable source.",
          )}
        </p>
      ) : (
        <ul className={styles.list}>
          {notebook.notes.map((note) => (
            <li key={note.id} className={styles.card}>
              <div className={styles.cardHead}>
                <strong className={styles.cardTitle}>{note.title}</strong>
                {note.promoted_source_id ? (
                  <span className={styles.promotedBadge}>
                    {t("In sources")}
                  </span>
                ) : null}
              </div>
              <p className={styles.cardBody}>{note.content_markdown}</p>
              <CitationStrip
                citations={note.citations}
                onSelect={onSelectCitation}
              />
              {notebook.canWrite ? (
                <div className={styles.cardActions}>
                  <button
                    type="button"
                    className={styles.actionButton}
                    disabled={notebook.busy}
                    onClick={() => startEdit(note)}
                  >
                    {t("Edit")}
                  </button>
                  <button
                    type="button"
                    className={styles.actionButton}
                    disabled={notebook.busy}
                    onClick={() => void notebook.promoteNote(note.id)}
                  >
                    {t("Promote to source")}
                  </button>
                  <button
                    type="button"
                    className={styles.dangerButton}
                    disabled={notebook.busy}
                    onClick={() => void notebook.deleteNote(note.id)}
                  >
                    {t("Delete")}
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
