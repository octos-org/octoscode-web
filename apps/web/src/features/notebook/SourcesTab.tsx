import {
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
} from "react";
import type {
  CitationRef,
  NotebookSourceRecord,
} from "@octos-org/octospace-client/protocol";
import {
  AlertTriangleIcon,
  FileIcon,
  FolderIcon,
  PlusIcon,
  ChevronDownIcon,
  GlobeIcon,
  SearchIcon,
  StickyNoteIcon,
  TrashIcon,
  UploadIcon,
} from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import {
  SENSITIVITY_LEVELS,
  SensitivityBadge,
  isSensitiveLabel,
} from "./SensitivityBadge.tsx";
import { SourceInspector } from "./SourceInspector.tsx";
import { SourceVerifier } from "./SourceVerifier.tsx";
import type { NotebookController } from "./use-notebook.ts";
import styles from "./SourcesTab.module.css";

interface SourcesTabProps {
  notebook: NotebookController;
  access: AttachmentAccess | null;
  onOpenWorkspaceFile?: ((path: string) => void) | undefined;
}

const ACCEPTED_FILES =
  ".pdf,.docx,.pptx,.xlsx,.md,.markdown,.txt,.csv,.tsv,.json,.html,.htm,.ts,.tsx,.js,.jsx,.py,.rs,.yaml,.yml,.toml,.wav,.mp3,.m4a,.ogg,.webm,.flac";

function sourceIcon(source: NotebookSourceRecord) {
  switch (source.kind) {
    case "url":
      return <GlobeIcon size={14} />;
    case "workspace_file":
      return <FolderIcon size={14} />;
    case "note":
      return <StickyNoteIcon size={14} />;
    default:
      return <FileIcon size={14} />;
  }
}

/**
 * Sources panel / rail: file/Office/PDF upload with scanned-PDF OCR handoff,
 * paste/URL/workspace ingestion with sensitivity classification, scoped FTS5 + CJK
 * passage search, Source Inspector, and inline Citation Source Verifier.
 */
export function SourcesTab({
  notebook,
  access,
  onOpenWorkspaceFile,
}: SourcesTabProps) {
  const t = useUiText();
  const formId = useId();
  const sensSelectId = useId();
  const titleFieldId = useId();
  const bodyFieldId = useId();
  const urlFieldId = useId();
  const wsPathFieldId = useId();
  const searchFieldId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [adding, setAdding] = useState(false);
  const [composerKind, setComposerKind] = useState<
    "none" | "text" | "url" | "workspace"
  >("none");
  const [titleInput, setTitleInput] = useState("");
  const [textInput, setTextInput] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [wsPathInput, setWsPathInput] = useState("");
  const [defaultSensitivity, setDefaultSensitivity] = useState<string>("");
  const [searchDraft, setSearchDraft] = useState(notebook.searchQuery);
  const [dragging, setDragging] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [sensitivityFilter, setSensitivityFilter] = useState<
    "all" | "sensitive"
  >("all");
  const textBodyRef = useRef<HTMLTextAreaElement>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);
  const wsPathInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const intent = notebook.sourceComposerIntent;
    if (!intent) return;
    setComposerKind(intent);
    notebook.clearSourceComposerIntent();
    requestAnimationFrame(() => {
      if (intent === "text") textBodyRef.current?.focus();
      else if (intent === "url") urlInputRef.current?.focus();
      else if (intent === "workspace") wsPathInputRef.current?.focus();
    });
  }, [notebook.sourceComposerIntent, notebook.clearSourceComposerIntent]);

  const hasSensitiveSources = notebook.sources.some((s) =>
    isSensitiveLabel(s.sensitivity_label),
  );
  const visibleSources =
    sensitivityFilter === "sensitive" && hasSensitiveSources
      ? notebook.sources.filter((s) => isSensitiveLabel(s.sensitivity_label))
      : notebook.sources;

  const readySources = notebook.sources.filter((s) => s.status === "ready");
  const allSelected =
    readySources.length > 0 && readySources.every((source) => source.selected);

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (!notebook.canWrite) return;
    const files = [...event.dataTransfer.files];
    if (files.length) {
      void notebook.addFiles(files, defaultSensitivity || undefined);
    }
  };

  const submitText = async () => {
    if (!textInput.trim()) return;
    await notebook.addTextSource(
      titleInput,
      textInput,
      defaultSensitivity || undefined,
    );
    setTitleInput("");
    setTextInput("");
    setComposerKind("none");
  };

  const submitUrl = async () => {
    if (!urlInput.trim()) return;
    await notebook.addUrlSource(
      urlInput,
      titleInput,
      defaultSensitivity || undefined,
    );
    setTitleInput("");
    setUrlInput("");
    setComposerKind("none");
  };

  const submitWorkspace = async () => {
    if (!wsPathInput.trim()) return;
    await notebook.addWorkspaceFile(
      wsPathInput,
      titleInput,
      defaultSensitivity || undefined,
    );
    setTitleInput("");
    setWsPathInput("");
    setComposerKind("none");
  };

  const citedSource = notebook.activeCitation
    ? notebook.sources.find(
        (source) => source.id === notebook.activeCitation?.source_id,
      )
    : undefined;

  const inspectedSource = notebook.inspectedSourceId
    ? notebook.sources.find(
        (source) => source.id === notebook.inspectedSourceId,
      )
    : undefined;

  const liveStatus = notebook.uploadStatus
    ? notebook.uploadStatus
    : notebook.searching
      ? t("Searching passages…")
      : notebook.searchSubmitted
        ? t("{count} matching passages", { count: notebook.searchHits.length })
        : "";

  return (
    <div
      className={`${styles.root}${dragging ? ` ${styles.dragging}` : ""}`}
      onDragOver={(event) => {
        if (!notebook.canWrite) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
          return;
        }
        setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <div className="sr-only" aria-live="polite">
        {liveStatus}
      </div>

      {notebook.error ? (
        <div className={styles.errorBanner} role="alert">
          <span>{notebook.error}</span>
          <button type="button" onClick={notebook.dismissError}>
            {t("Dismiss")}
          </button>
        </div>
      ) : null}

      {notebook.uploadStatus ? (
        <div className={styles.progressBanner} role="status">
          <span>{notebook.uploadStatus}</span>
        </div>
      ) : null}

      {notebook.scannedPdfPending ? (
        <div className={styles.ocrBanner} role="status">
          <div className={styles.ocrHead}>
            <AlertTriangleIcon size={14} />
            <strong>
              {t("{name} appears to be a scanned PDF", {
                name: notebook.scannedPdfPending.file.name,
              })}
            </strong>
          </div>
          <p className={styles.ocrCopy}>
            {t(
              "No embedded text layer was found. Run in-browser OCR to index pages with citations.",
            )}
          </p>
          <div className={styles.formButtons}>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={notebook.busy}
              onClick={() => void notebook.runOcrForScannedPdf()}
            >
              {t("Run OCR (browser)")}
            </button>
            <button
              type="button"
              className={styles.actionButton}
              disabled={notebook.busy}
              onClick={notebook.dismissScannedPdf}
            >
              {t("Dismiss")}
            </button>
          </div>
        </div>
      ) : null}

      {notebook.activeCitation ? (
        <SourceVerifier
          citation={notebook.activeCitation}
          citationList={notebook.activeCitationList}
          onStepCitation={notebook.stepCitation}
          source={citedSource}
          access={access}
          readSourceChunks={notebook.readSourceChunks}
          onClose={notebook.clearCitation}
        />
      ) : null}

      {inspectedSource ? (
        <SourceInspector
          source={inspectedSource}
          notebook={notebook}
          access={access}
          onOpenWorkspaceFile={onOpenWorkspaceFile}
          onClose={() => notebook.inspectSource(null)}
        />
      ) : null}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        hidden
        accept={ACCEPTED_FILES}
        aria-label={t("Upload notebook sources")}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) {
            setAdding(false);
            void notebook.addFiles(files, defaultSensitivity || undefined);
          }
        }}
      />
      {notebook.canWrite && (
        <>
          <button
            type="button"
            className={styles.addSources}
            aria-expanded={adding}
            aria-controls={formId}
            onClick={() => setAdding(!adding)}
          >
            <PlusIcon size={16} />
            {t("Add sources")}
            <ChevronDownIcon size={13} />
          </button>
          {adding && (
            <div id={formId} className={styles.actions}>
              <button
                type="button"
                className={styles.actionButton}
                disabled={notebook.busy}
                onClick={() => fileInputRef.current?.click()}
              >
                <UploadIcon size={14} />
                {t("Upload files")}
              </button>
              <button
                type="button"
                className={styles.actionButton}
                disabled={!notebook.canWrite || notebook.busy}
                aria-expanded={composerKind === "text"}
                aria-controls={`${formId}-text`}
                onClick={() => {
                  setComposerKind("text");
                  setAdding(false);
                  requestAnimationFrame(() => textBodyRef.current?.focus());
                }}
              >
                <StickyNoteIcon size={13} />
                {t("Paste text")}
              </button>
              <button
                type="button"
                className={styles.actionButton}
                disabled={!notebook.canWrite || notebook.busy}
                aria-expanded={composerKind === "url"}
                aria-controls={`${formId}-url`}
                onClick={() => {
                  setComposerKind("url");
                  setAdding(false);
                  requestAnimationFrame(() => urlInputRef.current?.focus());
                }}
              >
                <GlobeIcon size={13} />
                {t("Add URL")}
              </button>
              <button
                type="button"
                className={styles.actionButton}
                disabled={!notebook.canWrite || notebook.busy}
                aria-expanded={composerKind === "workspace"}
                aria-controls={`${formId}-workspace`}
                onClick={() => {
                  setComposerKind("workspace");
                  setAdding(false);
                  requestAnimationFrame(() => wsPathInputRef.current?.focus());
                }}
              >
                <FolderIcon size={13} />
                {t("Workspace file")}
              </button>
            </div>
          )}
        </>
      )}

      {notebook.canWrite ? (
        (adding || composerKind !== "none" || defaultSensitivity) && (
          <div className={styles.sensitivityRow}>
            <label htmlFor={sensSelectId} className={styles.inlineLabel}>
              {t("Default sensitivity")}
            </label>
            <select
              id={sensSelectId}
              className={styles.select}
              value={defaultSensitivity}
              onChange={(event) => setDefaultSensitivity(event.target.value)}
            >
              <option value="">{t("Unclassified")}</option>
              {SENSITIVITY_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {t(level)}
                </option>
              ))}
            </select>
          </div>
        )
      ) : (
        <p className={styles.readOnlyNote}>
          {t("Read-only access: you can search and verify sources.")}
        </p>
      )}

      {composerKind === "text" ? (
        <div id={`${formId}-text`} className={styles.inlineForm}>
          <label htmlFor={titleFieldId} className="sr-only">
            {t("Source title (optional)")}
          </label>
          <input
            id={titleFieldId}
            type="text"
            className={styles.input}
            placeholder={t("Source title (optional)")}
            value={titleInput}
            onChange={(event) => setTitleInput(event.target.value)}
          />
          <label htmlFor={bodyFieldId} className="sr-only">
            {t("Paste document or notes to index…")}
          </label>
          <textarea
            ref={textBodyRef}
            id={bodyFieldId}
            className={styles.textarea}
            rows={5}
            placeholder={t("Paste document or notes to index…")}
            value={textInput}
            onChange={(event) => setTextInput(event.target.value)}
          />
          <div className={styles.formButtons}>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={notebook.busy || !textInput.trim()}
              onClick={() => void submitText()}
            >
              {t("Add source")}
            </button>
            <button
              type="button"
              className={styles.actionButton}
              onClick={() => setComposerKind("none")}
            >
              {t("Cancel")}
            </button>
          </div>
        </div>
      ) : null}

      {composerKind === "url" ? (
        <div id={`${formId}-url`} className={styles.inlineForm}>
          <label htmlFor={urlFieldId} className="sr-only">
            {t("Source URL")}
          </label>
          <input
            ref={urlInputRef}
            id={urlFieldId}
            type="url"
            className={styles.input}
            placeholder="https://…"
            value={urlInput}
            onChange={(event) => setUrlInput(event.target.value)}
          />
          <label htmlFor={titleFieldId} className="sr-only">
            {t("Source title (optional)")}
          </label>
          <input
            id={titleFieldId}
            type="text"
            className={styles.input}
            placeholder={t("Source title (optional)")}
            value={titleInput}
            onChange={(event) => setTitleInput(event.target.value)}
          />
          <div className={styles.formButtons}>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={notebook.busy || !urlInput.trim()}
              onClick={() => void submitUrl()}
            >
              {t("Fetch & index")}
            </button>
            <button
              type="button"
              className={styles.actionButton}
              onClick={() => setComposerKind("none")}
            >
              {t("Cancel")}
            </button>
          </div>
        </div>
      ) : null}

      {composerKind === "workspace" ? (
        <div id={`${formId}-workspace`} className={styles.inlineForm}>
          <label htmlFor={wsPathFieldId} className="sr-only">
            {t("Workspace file path")}
          </label>
          <input
            ref={wsPathInputRef}
            id={wsPathFieldId}
            type="text"
            className={styles.input}
            placeholder={t("docs/architecture.md")}
            value={wsPathInput}
            onChange={(event) => setWsPathInput(event.target.value)}
          />
          <label htmlFor={titleFieldId} className="sr-only">
            {t("Source title (optional)")}
          </label>
          <input
            id={titleFieldId}
            type="text"
            className={styles.input}
            placeholder={t("Source title (optional)")}
            value={titleInput}
            onChange={(event) => setTitleInput(event.target.value)}
          />
          <div className={styles.formButtons}>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={notebook.busy || !wsPathInput.trim()}
              onClick={() => void submitWorkspace()}
            >
              {t("Index file")}
            </button>
            <button
              type="button"
              className={styles.actionButton}
              onClick={() => setComposerKind("none")}
            >
              {t("Cancel")}
            </button>
          </div>
        </div>
      ) : null}

      <form
        className={styles.searchBlock}
        onSubmit={(event) => {
          event.preventDefault();
          void notebook.runSearch(searchDraft);
        }}
      >
        <div className={styles.searchRow}>
          <label htmlFor={searchFieldId} className="sr-only">
            {t("Search indexed passages…")}
          </label>
          <input
            id={searchFieldId}
            type="search"
            className={styles.input}
            placeholder={t("Search indexed passages…")}
            value={searchDraft}
            onChange={(event) => {
              const value = event.target.value;
              setSearchDraft(value);
              if (!value.trim()) notebook.clearSearch();
            }}
          />
          <button
            type="submit"
            className={styles.actionButton}
            disabled={notebook.searching || !searchDraft.trim()}
          >
            <SearchIcon size={15} />
            <span className="sr-only">{t("Search")}</span>
          </button>
        </div>
        {notebook.sources.length > 0 &&
        (searchDraft.trim() || notebook.searchScope === "active") ? (
          <div
            className={styles.scopeRow}
            role="group"
            aria-label={t("Search scope")}
          >
            <button
              type="button"
              className={styles.scopeBtn}
              aria-pressed={notebook.searchScope === "all"}
              onClick={() => {
                notebook.setSearchScope("all");
                if (searchDraft.trim())
                  void notebook.runSearch(searchDraft, "all");
              }}
            >
              {t("All sources")}
            </button>
            <button
              type="button"
              className={styles.scopeBtn}
              aria-pressed={notebook.searchScope === "active"}
              onClick={() => {
                notebook.setSearchScope("active");
                if (searchDraft.trim())
                  void notebook.runSearch(searchDraft, "active");
              }}
            >
              {t("Active only")}
            </button>
          </div>
        ) : null}
      </form>

      {notebook.searchSubmitted && !notebook.searching ? (
        notebook.searchHits.length > 0 ? (
          <div className={styles.hits} aria-label={t("Passage search results")}>
            <div className={styles.sectionHeader}>
              <strong>
                {t("{count} matching passages", {
                  count: notebook.searchHits.length,
                })}
              </strong>
              <button
                type="button"
                className={styles.subtleButton}
                onClick={() => {
                  setSearchDraft("");
                  notebook.clearSearch();
                }}
              >
                {t("Clear")}
              </button>
            </div>
            {notebook.searchHits.map((hit, idx) => {
              const asCitation: CitationRef = {
                index: idx + 1,
                source_id: hit.source_id,
                source_title: hit.source_title,
                chunk_id: hit.chunk_id,
                ...(hit.page !== undefined ? { page: hit.page } : {}),
                ...(hit.line_start !== undefined
                  ? { line_start: hit.line_start }
                  : {}),
                ...(hit.line_end !== undefined
                  ? { line_end: hit.line_end }
                  : {}),
                quote: hit.snippet,
              };
              return (
                <button
                  key={hit.chunk_id}
                  type="button"
                  className={styles.hitCard}
                  onClick={() => notebook.openCitation(asCitation)}
                >
                  <div className={styles.hitHead}>
                    <strong>{hit.source_title}</strong>
                    {hit.page !== undefined ? (
                      <span>{t("p. {page}", { page: hit.page })}</span>
                    ) : null}
                  </div>
                  <p className={styles.hitSnippet}>{hit.snippet}</p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className={styles.noHits}>
            <span>
              {t('No passages matched "{query}".', {
                query: notebook.searchQuery,
              })}
            </span>
            <button
              type="button"
              className={styles.subtleButton}
              onClick={() => {
                setSearchDraft("");
                notebook.clearSearch();
              }}
            >
              {t("Clear")}
            </button>
          </div>
        )
      ) : null}

      <div className={styles.sectionHeader}>
        <strong>
          {t("Sources ({count})", { count: visibleSources.length })}
        </strong>
        {readySources.length > 0 && notebook.canWrite ? (
          <button
            type="button"
            className={styles.subtleButton}
            disabled={notebook.busy}
            onClick={() => void notebook.selectAllSources(!allSelected)}
          >
            {allSelected ? t("Deselect all") : t("Select all")}
          </button>
        ) : null}
      </div>

      {hasSensitiveSources ? (
        <div
          className={styles.scopeRow}
          role="group"
          aria-label={t("Filter by sensitivity")}
        >
          <button
            type="button"
            className={styles.scopeBtn}
            aria-pressed={sensitivityFilter === "all"}
            onClick={() => setSensitivityFilter("all")}
          >
            {t("All")}
          </button>
          <button
            type="button"
            className={styles.scopeBtn}
            aria-pressed={sensitivityFilter === "sensitive"}
            onClick={() => setSensitivityFilter("sensitive")}
          >
            {t("Confidential+")}
          </button>
        </div>
      ) : null}

      {notebook.loading && notebook.sources.length === 0 ? (
        <div className={styles.skeletons} aria-label={t("Loading sources…")}>
          <div className={styles.skeletonRow} />
          <div className={styles.skeletonRow} />
          <div className={styles.skeletonRow} />
        </div>
      ) : notebook.sources.length === 0 ? (
        <p className={styles.empty}>
          {t(
            "Drop PDF, DOCX, PPTX, XLSX, Markdown, CSV, or text files here, or paste notes and URLs to ground answers with clickable citations.",
          )}
        </p>
      ) : (
        <ul className={styles.list}>
          {visibleSources.map((source) => {
            const isReady = source.status === "ready";
            const isInspected = notebook.inspectedSourceId === source.id;
            return (
              <li
                key={source.id}
                className={`${styles.sourceItem}${isInspected ? ` ${styles.sourceInspected}` : ""}`}
              >
                <input
                  type="checkbox"
                  className={styles.checkbox}
                  checked={isReady && source.selected}
                  disabled={!notebook.canWrite || notebook.busy || !isReady}
                  aria-label={t("Include {name} in grounding", {
                    name: source.title,
                  })}
                  onChange={(event) =>
                    void notebook.toggleSource(source.id, event.target.checked)
                  }
                />
                <button
                  type="button"
                  className={styles.sourceInspectBtn}
                  onClick={() =>
                    notebook.inspectSource(isInspected ? null : source.id)
                  }
                >
                  <span className={styles.sourceTitleRow}>
                    <span className={styles.sourceKindIcon}>
                      {sourceIcon(source)}
                    </span>
                    <span className={styles.sourceTitle}>{source.title}</span>
                  </span>
                  <span className={styles.sourceMetaRow}>
                    <span className={styles.sourceMeta}>
                      {source.status === "indexing"
                        ? t("Indexing…")
                        : source.status === "failed"
                          ? source.error_message || t("Indexing failed")
                          : source.page_count !== undefined
                            ? source.page_count === 1
                              ? t("1 page · {words} words", {
                                  words: source.word_count,
                                })
                              : t("{pages} pages · {words} words", {
                                  pages: source.page_count,
                                  words: source.word_count,
                                })
                            : source.chunk_count === 1
                              ? t("1 chunk · {words} words", {
                                  words: source.word_count,
                                })
                              : t("{chunks} chunks · {words} words", {
                                  chunks: source.chunk_count,
                                  words: source.word_count,
                                })}
                    </span>
                    <SensitivityBadge
                      label={source.sensitivity_label}
                      compact
                    />
                  </span>
                </button>
                {notebook.canWrite ? (
                  confirmRemoveId === source.id ? (
                    <div className={styles.inlineConfirm}>
                      <button
                        type="button"
                        className={styles.removeConfirmBtn}
                        disabled={notebook.busy}
                        onClick={() => {
                          setConfirmRemoveId(null);
                          void notebook.removeSource(source.id);
                        }}
                      >
                        {t("Confirm")}
                      </button>
                      <button
                        type="button"
                        className={styles.subtleButton}
                        onClick={() => setConfirmRemoveId(null)}
                      >
                        {t("Cancel")}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className={styles.removeButton}
                      disabled={notebook.busy}
                      aria-label={t("Remove {name}", { name: source.title })}
                      title={t("Remove {name}", { name: source.title })}
                      onClick={() => setConfirmRemoveId(source.id)}
                    >
                      <TrashIcon size={13} />
                    </button>
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
