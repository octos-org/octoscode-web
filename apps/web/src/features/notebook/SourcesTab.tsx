import { useRef, useState, type DragEvent as ReactDragEvent } from "react";
import type { CitationRef } from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import { SourceVerifier } from "./SourceVerifier.tsx";
import type { NotebookController } from "./use-notebook.ts";
import styles from "./SourcesTab.module.css";

interface SourcesTabProps {
  notebook: NotebookController;
  access: AttachmentAccess | null;
}

const ACCEPTED_FILES =
  ".pdf,.md,.markdown,.txt,.csv,.json,.html,.htm,.ts,.tsx,.js,.jsx,.py,.rs,.yaml,.yml,.toml";

/** Sources panel tab: upload/paste/URL ingestion, selection checkboxes, FTS search, and citation verifier. */
export function SourcesTab({ notebook, access }: SourcesTabProps) {
  const t = useUiText();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [composerKind, setComposerKind] = useState<"none" | "text" | "url">(
    "none",
  );
  const [titleInput, setTitleInput] = useState("");
  const [textInput, setTextInput] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [searchDraft, setSearchDraft] = useState(notebook.searchQuery);
  const [dragging, setDragging] = useState(false);

  const allSelected =
    notebook.sources.length > 0 &&
    notebook.sources.every((source) => source.selected);

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (!notebook.canWrite) return;
    const files = [...event.dataTransfer.files];
    if (files.length) void notebook.addFiles(files);
  };

  const submitText = async () => {
    if (!textInput.trim()) return;
    await notebook.addTextSource(titleInput, textInput);
    setTitleInput("");
    setTextInput("");
    setComposerKind("none");
  };

  const submitUrl = async () => {
    if (!urlInput.trim()) return;
    await notebook.addUrlSource(urlInput, titleInput);
    setTitleInput("");
    setUrlInput("");
    setComposerKind("none");
  };

  const citedSource = notebook.activeCitation
    ? notebook.sources.find(
        (source) => source.id === notebook.activeCitation?.source_id,
      )
    : undefined;

  return (
    <div
      className={`${styles.root}${dragging ? ` ${styles.dragging}` : ""}`}
      onDragOver={(event) => {
        if (!notebook.canWrite) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      {notebook.error ? (
        <div className={styles.errorBanner} role="alert">
          <span>{notebook.error}</span>
          <button type="button" onClick={notebook.dismissError}>
            {t("Dismiss")}
          </button>
        </div>
      ) : null}

      {notebook.activeCitation ? (
        <SourceVerifier
          citation={notebook.activeCitation}
          source={citedSource}
          access={access}
          onClose={notebook.clearCitation}
        />
      ) : null}

      <div className={styles.actions}>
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
            if (files.length) void notebook.addFiles(files);
          }}
        />
        <button
          type="button"
          className={styles.primaryButton}
          disabled={!notebook.canWrite || notebook.busy}
          onClick={() => fileInputRef.current?.click()}
        >
          {t("Upload files")}
        </button>
        <button
          type="button"
          className={styles.actionButton}
          disabled={!notebook.canWrite || notebook.busy}
          aria-expanded={composerKind === "text"}
          onClick={() =>
            setComposerKind((current) => (current === "text" ? "none" : "text"))
          }
        >
          {t("Paste text")}
        </button>
        <button
          type="button"
          className={styles.actionButton}
          disabled={!notebook.canWrite || notebook.busy}
          aria-expanded={composerKind === "url"}
          onClick={() =>
            setComposerKind((current) => (current === "url" ? "none" : "url"))
          }
        >
          {t("Add URL")}
        </button>
      </div>

      {!notebook.canWrite ? (
        <p className={styles.readOnlyNote}>
          {t("Read-only access: you can search and verify sources.")}
        </p>
      ) : null}

      {composerKind === "text" ? (
        <div className={styles.inlineForm}>
          <input
            type="text"
            className={styles.input}
            placeholder={t("Source title (optional)")}
            value={titleInput}
            onChange={(event) => setTitleInput(event.target.value)}
          />
          <textarea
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
        <div className={styles.inlineForm}>
          <input
            type="url"
            className={styles.input}
            placeholder="https://…"
            value={urlInput}
            onChange={(event) => setUrlInput(event.target.value)}
          />
          <input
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

      <form
        className={styles.searchRow}
        onSubmit={(event) => {
          event.preventDefault();
          void notebook.runSearch(searchDraft);
        }}
      >
        <input
          type="search"
          className={styles.input}
          placeholder={t("Search indexed passages…")}
          aria-label={t("Search indexed passages…")}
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
          {t("Search")}
        </button>
      </form>

      {notebook.searchHits.length > 0 ? (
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
              ...(hit.line_end !== undefined ? { line_end: hit.line_end } : {}),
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
      ) : null}

      <div className={styles.sectionHeader}>
        <strong>
          {t("Sources ({count})", { count: notebook.sources.length })}
        </strong>
        {notebook.sources.length > 0 && notebook.canWrite ? (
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

      {notebook.loading && notebook.sources.length === 0 ? (
        <p className={styles.empty}>{t("Loading sources…")}</p>
      ) : notebook.sources.length === 0 ? (
        <p className={styles.empty}>
          {t(
            "Drop PDF, Markdown, CSV, or text files here, or paste notes and URLs to ground answers with clickable citations.",
          )}
        </p>
      ) : (
        <ul className={styles.list}>
          {notebook.sources.map((source) => (
            <li key={source.id} className={styles.sourceItem}>
              <label className={styles.sourceLabel}>
                <input
                  type="checkbox"
                  checked={source.selected}
                  disabled={!notebook.canWrite || notebook.busy}
                  onChange={(event) =>
                    void notebook.toggleSource(source.id, event.target.checked)
                  }
                />
                <span className={styles.sourceInfo}>
                  <span className={styles.sourceTitle}>{source.title}</span>
                  <span className={styles.sourceMeta}>
                    {source.page_count !== undefined
                      ? t("{pages} pages · {words} words", {
                          pages: source.page_count,
                          words: source.word_count,
                        })
                      : t("{chunks} chunks · {words} words", {
                          chunks: source.chunk_count,
                          words: source.word_count,
                        })}
                    {source.sensitivity_label
                      ? ` · ${source.sensitivity_label}`
                      : ""}
                  </span>
                </span>
              </label>
              {notebook.canWrite ? (
                <button
                  type="button"
                  className={styles.removeButton}
                  disabled={notebook.busy}
                  aria-label={t("Remove {name}", { name: source.title })}
                  onClick={() => void notebook.removeSource(source.id)}
                >
                  {t("Remove")}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
