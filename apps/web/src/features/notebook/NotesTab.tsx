import { lazy, Suspense, useId, useState } from "react";
import type {
  CitationRef,
  NotebookNoteRecord,
} from "@octos-org/octoscode-client/protocol";
import {
  CopyIcon,
  DownloadIcon,
  PencilIcon,
  PlusIcon,
  SparkIcon,
  TrashIcon,
} from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { CitationContext } from "./citation-context.ts";
import { CitationStrip } from "./CitationStrip.tsx";
import { stripStudioPrefix, studioBadgeForTitle } from "./studio-presets.ts";
import type { NotebookController } from "./use-notebook.ts";
import styles from "./NotesTab.module.css";

const MarkdownBody = lazy(() =>
  import("../markdown/MarkdownBody.tsx").then((m) => ({
    default: m.MarkdownBody,
  })),
);

interface NotesTabProps {
  notebook: NotebookController;
  onSelectCitation: (
    citation: CitationRef,
    allCitations?: readonly CitationRef[],
  ) => void;
  onJumpToSource?: ((sourceId: string) => void) | undefined;
  onSynthesizeNotes?:
    ((notes: readonly NotebookNoteRecord[]) => void) | undefined;
}

function downloadNoteMarkdown(title: string, content: string) {
  const safe =
    title
      .replace(/[^\w\u4e00-\u9fff-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "notebook-note";
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safe}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Notes tab: full Markdown + interactive inline `[N]` citations, Write/Preview
 * editor with keyboard shortcuts, Copy/Export `.md`, staleness-aware Promote-to-Source
 * flywheel, and multi-note synthesis.
 */
export function NotesTab({
  notebook,
  onSelectCitation,
  onJumpToSource,
  onSynthesizeNotes,
}: NotesTabProps) {
  const t = useUiText();
  const titleId = useId();
  const bodyId = useId();

  const [editing, setEditing] = useState<{
    noteId?: string;
    initialTitle: string;
    initialContent: string;
    title: string;
    content: string;
    citations: readonly CitationRef[];
  } | null>(null);
  const [editorMode, setEditorMode] = useState<"write" | "preview">("write");
  const [discardConfirm, setDiscardConfirm] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");

  const startNew = () => {
    setEditorMode("write");
    setDiscardConfirm(false);
    setEditing({
      initialTitle: "",
      initialContent: "",
      title: "",
      content: "",
      citations: [],
    });
  };

  const startEdit = (note: NotebookNoteRecord) => {
    setEditorMode("write");
    setDiscardConfirm(false);
    setEditing({
      noteId: note.id,
      initialTitle: note.title,
      initialContent: note.content_markdown,
      title: note.title,
      content: note.content_markdown,
      citations: note.citations,
    });
  };

  const isDirty = Boolean(
    editing &&
    (editing.title !== editing.initialTitle ||
      editing.content !== editing.initialContent),
  );

  const requestCancel = () => {
    if (isDirty && !discardConfirm) {
      setDiscardConfirm(true);
      return;
    }
    setDiscardConfirm(false);
    setEditing(null);
  };

  const submit = async () => {
    if (!editing || !editing.content.trim()) return;
    const saved = await notebook.saveNote({
      ...(editing.noteId ? { noteId: editing.noteId } : {}),
      title: editing.title,
      contentMarkdown: editing.content,
      citations: editing.citations,
    });
    if (saved) {
      setStatusMessage(t("Saved note {title}", { title: saved.title }));
      setEditing(null);
      setDiscardConfirm(false);
    }
  };

  const toggleSelected = (noteId: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(noteId)) next.delete(noteId);
      else next.add(noteId);
      return next;
    });
  };

  const toggleExpand = (noteId: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(noteId)) next.delete(noteId);
      else next.add(noteId);
      return next;
    });
  };

  const selectedNotes = notebook.notes.filter((n) => selectedIds.has(n.id));
  const sourcesById = new Map(notebook.sources.map((s) => [s.id, s]));

  const copyMarkdown = (note: NotebookNoteRecord) => {
    void navigator.clipboard?.writeText(note.content_markdown).then(() => {
      setCopiedId(note.id);
      setStatusMessage(t("Copied note Markdown"));
      window.setTimeout(
        () => setCopiedId((cur) => (cur === note.id ? null : cur)),
        1800,
      );
    });
  };

  const promoteSelected = async () => {
    for (const note of selectedNotes) {
      await notebook.promoteNote(note.id);
    }
    setSelectedIds(new Set());
    setStatusMessage(
      t("Promoted {count} note(s) to sources", { count: selectedNotes.length }),
    );
  };

  return (
    <div className={styles.root}>
      <div className="sr-only" aria-live="polite">
        {statusMessage}
      </div>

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
            <PlusIcon size={13} />
            {t("New note")}
          </button>
        ) : null}
      </div>

      {selectedNotes.length > 0 ? (
        <div
          className={styles.bulkBar}
          role="region"
          aria-label={t("Selected notes actions")}
        >
          <span className={styles.bulkCount}>
            {t("{count} selected", { count: selectedNotes.length })}
          </span>
          <div className={styles.bulkActions}>
            {onSynthesizeNotes ? (
              <button
                type="button"
                className={styles.primaryButton}
                disabled={notebook.busy}
                onClick={() => {
                  onSynthesizeNotes(selectedNotes);
                  setSelectedIds(new Set());
                }}
              >
                <SparkIcon size={13} />
                {t("Synthesize {count} notes", { count: selectedNotes.length })}
              </button>
            ) : null}
            {notebook.canWrite ? (
              <button
                type="button"
                className={styles.actionButton}
                disabled={notebook.busy}
                onClick={() => void promoteSelected()}
              >
                {t("Promote selected")}
              </button>
            ) : null}
            <button
              type="button"
              className={styles.subtleButton}
              onClick={() => setSelectedIds(new Set())}
            >
              {t("Clear")}
            </button>
          </div>
        </div>
      ) : null}

      {editing ? (
        <div
          className={styles.editor}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              void submit();
            }
          }}
        >
          <div className={styles.editorHeader}>
            <div
              className={styles.modeToggle}
              role="group"
              aria-label={t("Editor mode")}
            >
              <button
                type="button"
                className={styles.modeBtn}
                aria-pressed={editorMode === "write"}
                onClick={() => setEditorMode("write")}
              >
                {t("Write")}
              </button>
              <button
                type="button"
                className={styles.modeBtn}
                aria-pressed={editorMode === "preview"}
                onClick={() => setEditorMode("preview")}
              >
                {t("Preview")}
              </button>
            </div>
            <span className={styles.shortcutHint}>⌘/Ctrl+Enter</span>
          </div>

          <label htmlFor={titleId} className="sr-only">
            {t("Note title")}
          </label>
          <input
            id={titleId}
            type="text"
            className={styles.input}
            placeholder={t("Note title")}
            value={editing.title}
            onChange={(event) => {
              setDiscardConfirm(false);
              setEditing({ ...editing, title: event.target.value });
            }}
          />

          {editorMode === "write" ? (
            <>
              <label htmlFor={bodyId} className="sr-only">
                {t("Write Markdown notes…")}
              </label>
              <textarea
                id={bodyId}
                className={styles.textarea}
                rows={7}
                placeholder={t("Write Markdown notes…")}
                value={editing.content}
                onChange={(event) => {
                  setDiscardConfirm(false);
                  setEditing({ ...editing, content: event.target.value });
                }}
              />
            </>
          ) : (
            <div className={styles.previewPane}>
              <CitationContext.Provider
                value={{
                  citations: editing.citations,
                  onSelectCitation: (cite) =>
                    onSelectCitation(cite, editing.citations),
                }}
              >
                <Suspense
                  fallback={
                    <p className={styles.fallback}>{editing.content}</p>
                  }
                >
                  <MarkdownBody
                    text={editing.content || t("Nothing to preview yet.")}
                  />
                </Suspense>
              </CitationContext.Provider>
            </div>
          )}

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
              onClick={requestCancel}
            >
              {discardConfirm ? t("Discard unsaved changes?") : t("Cancel")}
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
          {notebook.notes.map((note) => {
            const studioTag = studioBadgeForTitle(note.title);
            const displayTitle = stripStudioPrefix(note.title);
            const promotedSource = note.promoted_source_id
              ? sourcesById.get(note.promoted_source_id)
              : undefined;
            const isStale = Boolean(
              promotedSource &&
              Date.parse(note.updated_at) -
                Date.parse(promotedSource.updated_at) >
                2000,
            );
            const isLong = note.content_markdown.length > 360;
            const isExpanded = expandedIds.has(note.id);
            const isChecked = selectedIds.has(note.id);
            const isSynced = Boolean(note.promoted_source_id) && !isStale;
            const previewMarkdown = stripDuplicateNoteHeading(
              note.content_markdown,
              displayTitle,
            );

            return (
              <li key={note.id} className={styles.card}>
                <div className={styles.cardHead}>
                  <div className={styles.cardHeadLeft}>
                    <input
                      type="checkbox"
                      className={styles.checkbox}
                      checked={isChecked}
                      aria-label={t("Select note {title}", {
                        title: displayTitle,
                      })}
                      onChange={() => toggleSelected(note.id)}
                    />
                    <div className={styles.titleStack}>
                      {studioTag ? (
                        <span className={styles.studioBadge}>
                          {t(studioTag)}
                        </span>
                      ) : null}
                      <strong className={styles.cardTitle}>
                        {displayTitle}
                      </strong>
                    </div>
                  </div>
                  {note.promoted_source_id ? (
                    <button
                      type="button"
                      className={styles.promotedBadge}
                      title={t("Inspect promoted source")}
                      onClick={() => {
                        if (note.promoted_source_id) {
                          onJumpToSource?.(note.promoted_source_id);
                        }
                      }}
                    >
                      {isStale ? t("Out of sync") : t("In sources")}
                    </button>
                  ) : null}
                </div>

                <CitationContext.Provider
                  value={{
                    citations: note.citations,
                    onSelectCitation: (cite) =>
                      onSelectCitation(cite, note.citations),
                  }}
                >
                  <div
                    className={`${styles.cardBody}${isLong && !isExpanded ? ` ${styles.cardBodyClamped}` : ""}`}
                  >
                    <Suspense
                      fallback={
                        <p className={styles.fallback}>{previewMarkdown}</p>
                      }
                    >
                      <MarkdownBody text={previewMarkdown} />
                    </Suspense>
                  </div>
                </CitationContext.Provider>

                {isLong ? (
                  <button
                    type="button"
                    className={styles.expandToggle}
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpand(note.id)}
                  >
                    {isExpanded ? t("Show less") : t("Show more")}
                  </button>
                ) : null}

                <CitationStrip
                  citations={note.citations}
                  onSelect={(cite, list) => onSelectCitation(cite, list)}
                />

                <div className={styles.cardActions}>
                  <button
                    type="button"
                    className={styles.actionButton}
                    onClick={() => copyMarkdown(note)}
                  >
                    <CopyIcon size={13} />
                    {copiedId === note.id ? t("Copied") : t("Copy")}
                  </button>
                  <button
                    type="button"
                    className={styles.actionButton}
                    onClick={() =>
                      downloadNoteMarkdown(displayTitle, note.content_markdown)
                    }
                  >
                    <DownloadIcon size={13} />
                    {t("Export .md")}
                  </button>
                  {notebook.canWrite ? (
                    <>
                      <button
                        type="button"
                        className={styles.actionButton}
                        disabled={notebook.busy}
                        onClick={() => startEdit(note)}
                      >
                        <PencilIcon size={13} />
                        {t("Edit")}
                      </button>
                      <button
                        type="button"
                        className={styles.actionButton}
                        disabled={notebook.busy || isSynced}
                        onClick={() =>
                          void notebook.promoteNote(note.id).then(() => {
                            setStatusMessage(
                              t("Synced {title} to sources", {
                                title: displayTitle,
                              }),
                            );
                          })
                        }
                      >
                        {note.promoted_source_id
                          ? isStale
                            ? t("Re-sync source")
                            : t("Synced in sources")
                          : t("Promote to source")}
                      </button>
                      {confirmDeleteId === note.id ? (
                        <>
                          <button
                            type="button"
                            className={styles.dangerButton}
                            disabled={notebook.busy}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void notebook.deleteNote(note.id);
                            }}
                          >
                            {t("Confirm")}
                          </button>
                          <button
                            type="button"
                            className={styles.subtleButton}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            {t("Cancel")}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className={styles.dangerButton}
                          disabled={notebook.busy}
                          onClick={() => setConfirmDeleteId(note.id)}
                        >
                          <TrashIcon size={13} />
                          {t("Delete")}
                        </button>
                      )}
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function stripDuplicateNoteHeading(markdown: string, title: string): string {
  const match = /^\s*#{1,3}\s+(.+?)\s*(?:\r?\n|$)/.exec(markdown);
  if (!match?.[1]) return markdown;
  const heading = match[1].trim().toLowerCase();
  const normalizedTitle = title.trim().toLowerCase();
  if (
    heading === normalizedTitle ||
    normalizedTitle.startsWith(heading) ||
    heading.startsWith(normalizedTitle)
  ) {
    return markdown.slice(match[0].length).trimStart();
  }
  return markdown;
}
