import { lazy, Suspense, useId, useState } from "react";
import type {
  CitationRef,
  NotebookNoteRecord,
} from "@octos-org/octospace-client/protocol";
import type { MediaCapabilities } from "@octos-org/octospace-client/media-proxy";
import {
  CopyIcon,
  DownloadIcon,
  ExpandIcon,
  PencilIcon,
  PlusIcon,
  SparkIcon,
  TrashIcon,
} from "../../ui/Icon.tsx";
import { DocumentFullscreenModal } from "../artifact-preview/DocumentFullscreenModal.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { CitationContext } from "./citation-context.ts";
import { CitationStrip } from "./CitationStrip.tsx";
import {
  STUDIO_PRESETS,
  stripStudioPrefix,
  studioBadgeForTitle,
  type StudioPreset,
} from "./studio-presets.ts";
import type { NotebookController } from "./use-notebook.ts";
import styles from "./NotesTab.module.css";

const MarkdownBody = lazy(() =>
  import("../markdown/MarkdownBody.tsx").then((m) => ({
    default: m.MarkdownBody,
  })),
);

interface NotesTabProps {
  notebook: NotebookController;
  mediaCapabilities?: MediaCapabilities | null | undefined;
  turnRunning?: boolean | undefined;
  onSelectCitation: (
    citation: CitationRef,
    allCitations?: readonly CitationRef[],
  ) => void;
  onJumpToSource?: ((sourceId: string) => void) | undefined;
  onSynthesizeNotes?:
    ((notes: readonly NotebookNoteRecord[]) => void) | undefined;
  onCreatePodcastFromNotes?:
    ((notes: readonly NotebookNoteRecord[]) => void) | undefined;
  onCreateVideoFromNotes?:
    ((notes: readonly NotebookNoteRecord[]) => void) | undefined;
  onOpenStudioWithNotes?:
    ((notes: readonly NotebookNoteRecord[]) => void) | undefined;
  onRunStudioPresetOnNotes?:
    | ((preset: StudioPreset, notes: readonly NotebookNoteRecord[]) => void)
    | undefined;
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
  mediaCapabilities,
  turnRunning = false,
  onSelectCitation,
  onJumpToSource,
  onSynthesizeNotes,
  onCreatePodcastFromNotes,
  onCreateVideoFromNotes,
  onOpenStudioWithNotes,
  onRunStudioPresetOnNotes,
}: NotesTabProps) {
  const t = useUiText();
  const titleId = useId();
  const bodyId = useId();

  const [editing, setEditing] = useState<{
    original?: NotebookNoteRecord;
    title: string;
    content: string;
  } | null>(null);
  const original = editing?.original;
  const citations = original?.citations ?? [];
  const [editorMode, setEditorMode] = useState<"write" | "preview">("write");
  const [discardConfirm, setDiscardConfirm] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fullscreenNote, setFullscreenNote] =
    useState<NotebookNoteRecord | null>(null);
  const [studioMenuTarget, setStudioMenuTarget] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");

  const startNew = () => {
    setEditorMode("write");
    setDiscardConfirm(false);
    setEditing({ title: "", content: "" });
  };

  const startEdit = (note: NotebookNoteRecord) => {
    setEditorMode("write");
    setDiscardConfirm(false);
    setEditing({
      original: note,
      title: note.title,
      content: note.content_markdown,
    });
  };

  const isDirty = Boolean(
    editing &&
    (editing.title !== (original?.title ?? "") ||
      editing.content !== (original?.content_markdown ?? "")),
  );

  const requestCancel = () => {
    if (isDirty && !discardConfirm) {
      setDiscardConfirm(true);
      return;
    }
    setDiscardConfirm(false);
    setEditing(null);
  };

  const canSave =
    notebook.canWrite &&
    !notebook.loading &&
    !notebook.busy &&
    editing?.content.trim();
  // A live call may append while editing. A competing rewrite needs a choice.
  const latest =
    original && notebook.notes.find((note) => note.id === original.id);
  const appended =
    original &&
    latest?.title === original.title &&
    latest.content_markdown.startsWith(original.content_markdown)
      ? latest.content_markdown.slice(original.content_markdown.length)
      : "";
  const conflict =
    original &&
    !notebook.loading &&
    !appended &&
    latest?.updated_at !== original.updated_at;
  const submit = async (copy = false) => {
    if (!editing || !canSave || (conflict && !copy)) return;
    const base = copy ? undefined : latest;
    const saved = await notebook.saveNote({
      ...(base ? { noteId: base.id, ifUpdatedAt: base.updated_at } : {}),
      title: editing.title,
      contentMarkdown: copy ? editing.content : editing.content + appended,
      citations: base?.citations ?? citations,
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
        <div className={styles.toolbarActions}>
          {notebook.notes.length > 0 ? (
            <button
              type="button"
              className={styles.subtleButton}
              onClick={() => {
                if (selectedIds.size === notebook.notes.length) {
                  setSelectedIds(new Set());
                } else {
                  setSelectedIds(new Set(notebook.notes.map((n) => n.id)));
                }
              }}
            >
              {selectedIds.size === notebook.notes.length
                ? t("Clear")
                : t("Select all")}
            </button>
          ) : null}
          {notebook.canWrite ? (
            <button
              type="button"
              className={styles.primaryButton}
              disabled={notebook.busy || Boolean(editing)}
              onClick={startNew}
            >
              <PlusIcon size={13} />
              {t("New note")}
            </button>
          ) : null}
        </div>
      </div>

      {selectedNotes.length > 0 ? (
        <div
          className={styles.bulkBar}
          role="region"
          aria-label={t("Selected notes actions")}
          data-notes-bulk-bar="active"
        >
          <span className={styles.bulkCount}>
            {t("{count} selected", { count: selectedNotes.length })}
          </span>
          <div className={styles.bulkActions}>
            {onCreatePodcastFromNotes &&
            (mediaCapabilities?.podcast || mediaCapabilities?.tts) ? (
              <button
                type="button"
                className={styles.primaryButton}
                data-notes-action="podcast"
                disabled={notebook.busy}
                onClick={() => {
                  onCreatePodcastFromNotes(selectedNotes);
                  setSelectedIds(new Set());
                }}
              >
                <SparkIcon size={13} />
                {t("Podcast")}
              </button>
            ) : null}
            {onCreateVideoFromNotes && mediaCapabilities?.video ? (
              <button
                type="button"
                className={styles.primaryButton}
                data-notes-action="video"
                disabled={notebook.busy}
                onClick={() => {
                  onCreateVideoFromNotes(selectedNotes);
                  setSelectedIds(new Set());
                }}
              >
                <SparkIcon size={13} />
                {t("Video")}
              </button>
            ) : null}
            {onSynthesizeNotes ? (
              <button
                type="button"
                className={styles.actionButton}
                data-notes-action="synthesize"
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
            {onRunStudioPresetOnNotes && notebook.canWrite ? (
              <button
                type="button"
                className={styles.actionButton}
                data-notes-action="studio-menu"
                aria-expanded={studioMenuTarget === "__bulk__"}
                disabled={notebook.busy || turnRunning}
                onClick={() =>
                  setStudioMenuTarget((cur) =>
                    cur === "__bulk__" ? null : "__bulk__",
                  )
                }
              >
                {t("Studio")} ▾
              </button>
            ) : onOpenStudioWithNotes && notebook.canWrite ? (
              <button
                type="button"
                className={styles.actionButton}
                data-notes-action="studio"
                disabled={notebook.busy}
                onClick={() => {
                  onOpenStudioWithNotes(selectedNotes);
                  setSelectedIds(new Set());
                }}
              >
                {t("Open in Studio")}
              </button>
            ) : notebook.canWrite ? (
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
              onClick={() => {
                setSelectedIds(new Set());
                if (studioMenuTarget === "__bulk__") setStudioMenuTarget(null);
              }}
            >
              {t("Clear")}
            </button>
          </div>
          {studioMenuTarget === "__bulk__" && onRunStudioPresetOnNotes ? (
            <div className={styles.studioPresetTray} role="group">
              {STUDIO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={styles.presetPill}
                  disabled={notebook.busy || turnRunning}
                  onClick={() => {
                    onRunStudioPresetOnNotes(preset, selectedNotes);
                    setStudioMenuTarget(null);
                    setSelectedIds(new Set());
                  }}
                >
                  <SparkIcon size={11} />
                  {t(preset.title)}
                </button>
              ))}
              {onOpenStudioWithNotes ? (
                <button
                  type="button"
                  className={styles.presetPill}
                  disabled={notebook.busy}
                  onClick={() => {
                    onOpenStudioWithNotes(selectedNotes);
                    setStudioMenuTarget(null);
                    setSelectedIds(new Set());
                  }}
                >
                  {t("Open in Studio")}
                </button>
              ) : null}
            </div>
          ) : null}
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
                  citations,
                  onSelectCitation: (cite) => onSelectCitation(cite, citations),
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

          {conflict ? (
            <div className={styles.errorBanner} role="alert">
              {t("This note changed or was deleted. Your draft is still here.")}
            </div>
          ) : null}
          <div className={styles.editorActions}>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={!canSave}
              onClick={() => void submit(Boolean(conflict))}
            >
              {conflict ? t("Save as new note") : t("Save note")}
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

                {(onCreatePodcastFromNotes &&
                  (mediaCapabilities?.podcast || mediaCapabilities?.tts)) ||
                (onCreateVideoFromNotes && mediaCapabilities?.video) ||
                (onRunStudioPresetOnNotes && notebook.canWrite) ||
                (onOpenStudioWithNotes && notebook.canWrite) ? (
                  <div
                    className={styles.studioRow}
                    data-note-studio-bar={note.id}
                  >
                    <span className={styles.studioLabel}>
                      <SparkIcon size={12} />
                      {t("Studio")}
                    </span>
                    {onCreatePodcastFromNotes &&
                    (mediaCapabilities?.podcast || mediaCapabilities?.tts) ? (
                      <button
                        type="button"
                        className={styles.studioChip}
                        data-note-action="podcast"
                        disabled={notebook.busy}
                        onClick={() => onCreatePodcastFromNotes([note])}
                      >
                        {t("Podcast")}
                      </button>
                    ) : null}
                    {onCreateVideoFromNotes && mediaCapabilities?.video ? (
                      <button
                        type="button"
                        className={styles.studioChip}
                        data-note-action="video"
                        disabled={notebook.busy}
                        onClick={() => onCreateVideoFromNotes([note])}
                      >
                        {t("Video")}
                      </button>
                    ) : null}
                    {onRunStudioPresetOnNotes && notebook.canWrite ? (
                      <button
                        type="button"
                        className={styles.studioChip}
                        data-note-action="studio-menu"
                        aria-expanded={studioMenuTarget === note.id}
                        disabled={notebook.busy || turnRunning}
                        onClick={() =>
                          setStudioMenuTarget((cur) =>
                            cur === note.id ? null : note.id,
                          )
                        }
                      >
                        {t("More Studio")} ▾
                      </button>
                    ) : null}
                    {studioMenuTarget === note.id &&
                    onRunStudioPresetOnNotes ? (
                      <div className={styles.studioPresetTray} role="group">
                        {STUDIO_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            className={styles.presetPill}
                            disabled={notebook.busy || turnRunning}
                            onClick={() => {
                              onRunStudioPresetOnNotes(preset, [note]);
                              setStudioMenuTarget(null);
                            }}
                          >
                            <SparkIcon size={11} />
                            {t(preset.title)}
                          </button>
                        ))}
                        {onOpenStudioWithNotes ? (
                          <button
                            type="button"
                            className={styles.presetPill}
                            disabled={notebook.busy}
                            onClick={() => {
                              onOpenStudioWithNotes([note]);
                              setStudioMenuTarget(null);
                            }}
                          >
                            {t("Open in Studio")}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className={styles.cardActions}>
                  <button
                    type="button"
                    className={styles.actionButton}
                    aria-haspopup="dialog"
                    aria-label={t("View {name} full screen", {
                      name: displayTitle,
                    })}
                    data-tip={t("Full screen")}
                    data-tip-side="bottom"
                    data-note-fullscreen-trigger=""
                    onClick={() => setFullscreenNote(note)}
                  >
                    <ExpandIcon size={13} />
                    {t("Full screen")}
                  </button>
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
                        disabled={notebook.busy || Boolean(editing)}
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
      {fullscreenNote ? (
        <DocumentFullscreenModal
          name={stripStudioPrefix(fullscreenNote.title)}
          badge="MD"
          kind="markdown"
          canDownload
          onDownload={() =>
            downloadNoteMarkdown(
              stripStudioPrefix(fullscreenNote.title),
              fullscreenNote.content_markdown,
            )
          }
          onClose={() => setFullscreenNote(null)}
        >
          <CitationContext.Provider
            value={{
              citations: fullscreenNote.citations,
              onSelectCitation: (cite) => {
                const cites = fullscreenNote.citations;
                setFullscreenNote(null);
                onSelectCitation(cite, cites);
              },
            }}
          >
            <Suspense
              fallback={
                <p className={styles.fallback}>
                  {fullscreenNote.content_markdown}
                </p>
              }
            >
              <MarkdownBody
                text={stripDuplicateNoteHeading(
                  fullscreenNote.content_markdown,
                  stripStudioPrefix(fullscreenNote.title),
                )}
                tocScopeId={`note-fs-${fullscreenNote.id}`}
              />
            </Suspense>
          </CitationContext.Provider>
        </DocumentFullscreenModal>
      ) : null}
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
