import { lazy, Suspense, useEffect, useId, useState } from "react";
import type {
  NotebookChunkHit,
  NotebookSourceRecord,
} from "@octos-org/octospace-client/protocol";
import { downloadBlob } from "../../shared/download-text.ts";
import { errorMessage } from "../../shared/errors.ts";
import {
  ExpandIcon,
  FileIcon,
  FolderIcon,
  GlobeIcon,
  StickyNoteIcon,
  TrashIcon,
} from "../../ui/Icon.tsx";
import { artifactKind } from "../artifact-preview/artifact-kind.ts";
import {
  DocumentFullscreenModal,
  type FullscreenDocumentKind,
} from "../artifact-preview/DocumentFullscreenModal.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import {
  SENSITIVITY_LEVELS,
  SensitivityBadge,
  normalizeSensitivity,
} from "./SensitivityBadge.tsx";
import type { NotebookController } from "./use-notebook.ts";
import styles from "./SourceInspector.module.css";

const MarkdownBody = lazy(() =>
  import("../markdown/MarkdownBody.tsx").then((m) => ({
    default: m.MarkdownBody,
  })),
);
const PdfPreview = lazy(() =>
  import("../artifact-preview/PdfPreview.tsx").then((m) => ({
    default: m.PdfPreview,
  })),
);
const SandboxPreview = lazy(() =>
  import("../artifact-preview/SandboxPreview.tsx").then((m) => ({
    default: m.SandboxPreview,
  })),
);

interface SourceInspectorProps {
  source: NotebookSourceRecord;
  notebook: Pick<
    NotebookController,
    "canWrite" | "busy" | "readSourceChunks" | "updateSource" | "removeSource"
  >;
  access?: AttachmentAccess | null | undefined;
  onOpenWorkspaceFile?: ((path: string) => void) | undefined;
  onClose: () => void;
}

function sourceDocumentKind(
  source: NotebookSourceRecord,
): FullscreenDocumentKind | null {
  const mime = source.mime_type?.toLowerCase() ?? "";
  if (mime === "application/pdf") return "pdf";
  if (mime === "text/html" || mime === "application/xhtml+xml") return "html";
  if (mime === "text/markdown" || mime === "text/x-markdown") return "markdown";
  const detected = artifactKind(source.workspace_path ?? source.title);
  if (detected === "pdf" || detected === "html" || detected === "markdown") {
    return detected;
  }
  return null;
}

const PAGE_LIMIT = 5;

function safeExternalUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

function sourceKindIcon(kind: NotebookSourceRecord["kind"]) {
  switch (kind) {
    case "url":
      return <GlobeIcon size={15} />;
    case "workspace_file":
      return <FolderIcon size={15} />;
    case "note":
      return <StickyNoteIcon size={15} />;
    default:
      return <FileIcon size={15} />;
  }
}

/**
 * Inspect and manage an individual notebook source: edit title & sensitivity
 * classification, browse indexed chunks in reading order, and safely delete.
 */
export function SourceInspector({
  source,
  notebook,
  access,
  onOpenWorkspaceFile,
  onClose,
}: SourceInspectorProps) {
  const t = useUiText();
  const titleId = useId();
  const sensId = useId();
  const [titleDraft, setTitleDraft] = useState(source.title);
  const [sensDraft, setSensDraft] = useState(
    normalizeSensitivity(source.sensitivity_label) ?? "",
  );
  const [chunks, setChunks] = useState<NotebookChunkHit[]>([]);
  const [totalChunks, setTotalChunks] = useState(source.chunk_count);
  const [offset, setOffset] = useState(0);
  const [loadingChunks, setLoadingChunks] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [sourceBlob, setSourceBlob] = useState<Blob | null>(null);
  const [sourceText, setSourceText] = useState<string | null>(null);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);

  const docKind = sourceDocumentKind(source);
  const canOpenFullscreenBlob = Boolean(
    docKind &&
    access &&
    (source.file_handle ||
      (source.workspace_path &&
        access.downloadWorkspaceFile &&
        access.workspacePathAvailable?.(source.workspace_path))),
  );

  useEffect(() => {
    setTitleDraft(source.title);
    setSensDraft(normalizeSensitivity(source.sensitivity_label) ?? "");
    setOffset(0);
    setConfirmDelete(false);
    setFullscreenOpen(false);
    setSourceBlob(null);
    setSourceText(null);
    setSourceError(null);
  }, [source.id, source.title, source.sensitivity_label]);

  useEffect(() => {
    if (!fullscreenOpen || !docKind || !access) return;
    let active = true;
    const controller = new AbortController();
    setSourceLoading(true);
    setSourceError(null);
    const reader = source.file_handle
      ? access.download(source.file_handle, controller.signal)
      : source.workspace_path && access.downloadWorkspaceFile
        ? access.downloadWorkspaceFile(source.workspace_path, controller.signal)
        : null;
    if (!reader) {
      setSourceLoading(false);
      return;
    }
    void reader
      .then(async (blob) => {
        const text = docKind === "markdown" ? await blob.text() : null;
        if (!active || controller.signal.aborted) return;
        setSourceBlob(blob);
        setSourceText(text);
      })
      .catch((reason: unknown) => {
        if (active && !controller.signal.aborted) {
          setSourceError(errorMessage(reason));
        }
      })
      .finally(() => {
        if (active) setSourceLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    access,
    docKind,
    fullscreenOpen,
    source.file_handle,
    source.workspace_path,
  ]);

  const readSourceChunks = notebook.readSourceChunks;
  useEffect(() => {
    let live = true;
    setLoadingChunks(true);
    void readSourceChunks({ sourceId: source.id, offset, limit: PAGE_LIMIT })
      .then((res) => {
        if (!live || !res) return;
        setChunks(res.chunks);
        setTotalChunks(res.total_chunks);
      })
      .finally(() => {
        if (live) setLoadingChunks(false);
      });
    return () => {
      live = false;
    };
  }, [source.id, offset, readSourceChunks]);

  const dirty =
    titleDraft.trim() !== source.title ||
    sensDraft !== (normalizeSensitivity(source.sensitivity_label) ?? "");

  const saveChanges = async () => {
    if (!titleDraft.trim()) return;
    await notebook.updateSource({
      sourceId: source.id,
      title: titleDraft.trim(),
      sensitivityLabel: sensDraft,
    });
  };

  return (
    <section
      className={styles.inspector}
      aria-label={t("Source inspector")}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className={styles.header}>
        <div className={styles.heading}>
          {sourceKindIcon(source.kind)}
          <strong className={styles.title}>{source.title}</strong>
          <SensitivityBadge label={source.sensitivity_label} compact />
        </div>
        <div className={styles.pager}>
          {canOpenFullscreenBlob ? (
            <button
              type="button"
              className={styles.button}
              aria-haspopup="dialog"
              aria-label={t("View {name} full screen", { name: source.title })}
              data-tip={t("Full screen")}
              data-tip-side="bottom"
              data-source-fullscreen-trigger=""
              onClick={() => setFullscreenOpen(true)}
            >
              <ExpandIcon size={13} />
              {t("Full screen")}
            </button>
          ) : null}
          {source.workspace_path && onOpenWorkspaceFile ? (
            <button
              type="button"
              className={styles.button}
              onClick={() => onOpenWorkspaceFile(source.workspace_path!)}
            >
              {t("Preview")}
            </button>
          ) : null}
          <button type="button" className={styles.button} onClick={onClose}>
            {t("Close")}
          </button>
        </div>
      </header>

      <div className={styles.metaRow}>
        <span>
          {source.page_count !== undefined
            ? t("{pages} pages · {chunks} chunks · {words} words", {
                pages: source.page_count,
                chunks: source.chunk_count,
                words: source.word_count,
              })
            : t("{chunks} chunks · {words} words", {
                chunks: source.chunk_count,
                words: source.word_count,
              })}
        </span>
        {source.workspace_path ? (
          <code className={styles.pathCode}>{source.workspace_path}</code>
        ) : null}
        {(() => {
          const safeUrl = safeExternalUrl(source.source_url);
          return safeUrl ? (
            <a
              className={styles.urlLink}
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {safeUrl}
            </a>
          ) : null;
        })()}
      </div>

      {source.status === "failed" && source.error_message ? (
        <p className={styles.errorBox} role="alert">
          {source.error_message}
        </p>
      ) : null}

      {notebook.canWrite ? (
        <div className={styles.editGrid}>
          <div className={styles.field}>
            <label htmlFor={titleId} className={styles.label}>
              {t("Source title")}
            </label>
            <input
              id={titleId}
              type="text"
              className={styles.input}
              value={titleDraft}
              onChange={(event) => setTitleDraft(event.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor={sensId} className={styles.label}>
              {t("Sensitivity classification")}
            </label>
            <select
              id={sensId}
              className={styles.select}
              value={sensDraft}
              onChange={(event) => setSensDraft(event.target.value)}
            >
              <option value="">{t("Unclassified")}</option>
              {SENSITIVITY_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {t(level)}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.actionRow}>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={notebook.busy || !dirty || !titleDraft.trim()}
              onClick={() => void saveChanges()}
            >
              {t("Save changes")}
            </button>
            {confirmDelete ? (
              <div className={styles.confirmGroup}>
                <button
                  type="button"
                  className={styles.dangerButton}
                  disabled={notebook.busy}
                  onClick={() => void notebook.removeSource(source.id)}
                >
                  {t("Confirm remove")}
                </button>
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => setConfirmDelete(false)}
                >
                  {t("Cancel")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={styles.dangerButton}
                disabled={notebook.busy}
                onClick={() => setConfirmDelete(true)}
              >
                <TrashIcon size={13} />
                {t("Remove")}
              </button>
            )}
          </div>
        </div>
      ) : null}

      <div className={styles.previewSection}>
        <div className={styles.previewHead}>
          <strong>
            {t("Indexed passages ({count})", { count: totalChunks })}
          </strong>
          {totalChunks > PAGE_LIMIT ? (
            <div className={styles.pager}>
              <button
                type="button"
                className={styles.button}
                disabled={offset === 0 || loadingChunks}
                onClick={() => setOffset((v) => Math.max(0, v - PAGE_LIMIT))}
              >
                {t("Previous")}
              </button>
              <button
                type="button"
                className={styles.button}
                disabled={offset + PAGE_LIMIT >= totalChunks || loadingChunks}
                onClick={() => setOffset((v) => v + PAGE_LIMIT)}
              >
                {t("Next")}
              </button>
            </div>
          ) : null}
        </div>
        {loadingChunks ? (
          <p className={styles.muted}>{t("Loading indexed passages…")}</p>
        ) : chunks.length === 0 ? (
          <p className={styles.muted}>{t("No indexed passages available.")}</p>
        ) : (
          <ol className={styles.chunkList}>
            {chunks.map((chunk) => (
              <li key={chunk.chunk_id} className={styles.chunkItem}>
                <div className={styles.chunkHead}>
                  <span>
                    {chunk.section_heading
                      ? chunk.section_heading
                      : t("Passage {n}", { n: chunk.chunk_index + 1 })}
                  </span>
                  {chunk.page !== undefined ? (
                    <span>{t("p. {page}", { page: chunk.page })}</span>
                  ) : chunk.line_start !== undefined ? (
                    <span>{t("Line {line}", { line: chunk.line_start })}</span>
                  ) : null}
                </div>
                <p className={styles.chunkBody}>{chunk.snippet}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
      {fullscreenOpen && docKind ? (
        <DocumentFullscreenModal
          name={source.title}
          badge={docKind === "markdown" ? "MD" : docKind.toUpperCase()}
          path={source.workspace_path}
          kind={docKind}
          canDownload={Boolean(sourceBlob)}
          onDownload={
            sourceBlob
              ? () => downloadBlob(sourceBlob, source.title)
              : undefined
          }
          onClose={() => setFullscreenOpen(false)}
        >
          {sourceLoading ? (
            <p className={styles.muted} role="status">
              {t("Loading preview…")}
            </p>
          ) : sourceError ? (
            <p className={styles.errorBox} role="alert">
              {sourceError}
            </p>
          ) : (
            <Suspense
              fallback={
                <p className={styles.muted} role="status">
                  {t("Loading preview…")}
                </p>
              }
            >
              {docKind === "markdown" && sourceText !== null ? (
                <MarkdownBody
                  text={sourceText}
                  tocScopeId={`src-fs-${source.id}`}
                />
              ) : docKind === "pdf" && sourceBlob ? (
                <PdfPreview blob={sourceBlob} name={source.title} fullScreen />
              ) : docKind === "html" && sourceBlob ? (
                <SandboxPreview
                  blob={sourceBlob}
                  name={source.title}
                  svg={false}
                  fullScreen
                />
              ) : null}
            </Suspense>
          )}
        </DocumentFullscreenModal>
      ) : null}
    </section>
  );
}
