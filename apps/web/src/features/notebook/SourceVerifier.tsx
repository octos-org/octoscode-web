import {
  Fragment,
  lazy,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type {
  CitationRef,
  NotebookChunkHit,
  NotebookSourceChunksResult,
  NotebookSourceRecord,
} from "@octos-org/octospace-client/protocol";
import { errorMessage } from "../../shared/errors.ts";
import { ExpandIcon, GlobeIcon } from "../../ui/Icon.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import { SensitivityBadge } from "./SensitivityBadge.tsx";
import styles from "./SourceVerifier.module.css";

const PdfPreview = lazy(() =>
  import("../artifact-preview/PdfPreview.tsx").then((module) => ({
    default: module.PdfPreview,
  })),
);

interface SourceVerifierProps {
  citation: CitationRef;
  citationList?: readonly CitationRef[] | undefined;
  onStepCitation?: ((delta: -1 | 1) => void) | undefined;
  source: NotebookSourceRecord | undefined;
  access: AttachmentAccess | null;
  readSourceChunks?:
    | ((options: {
        sourceId?: string;
        aroundChunkId?: string;
        window?: number;
      }) => Promise<NotebookSourceChunksResult | null>)
    | undefined;
  onClose: () => void;
}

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

function renderHighlightedChunk(text: string, quote: string) {
  const cleanQuote = quote.replace(/…+$/g, "").replace(/^…+/g, "").trim();
  if (cleanQuote.length < 6) return text;
  const probe = cleanQuote.slice(0, 64).toLowerCase();
  const idx = text.toLowerCase().indexOf(probe);
  if (idx === -1) return text;
  const end = Math.min(text.length, idx + cleanQuote.length);
  return (
    <Fragment>
      {text.slice(0, idx)}
      <mark className={styles.mark}>{text.slice(idx, end)}</mark>
      {text.slice(end)}
    </Fragment>
  );
}

/**
 * Verifies a clicked `[N]` citation: renders highlighted PDF pages (via canvas overlay)
 * OR surrounding line-numbered source chunks (via `notebook/source/chunks`), with
 * Prev/Next citation stepping, Escape scoping, and an Expand Reader modal.
 */
export function SourceVerifier({
  citation,
  citationList = [],
  onStepCitation,
  source,
  access,
  readSourceChunks,
  onClose,
}: SourceVerifierProps) {
  const t = useUiText();
  const rootRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const modalTitleId = useId();

  useEffect(() => {
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active !== document.body &&
      !rootRef.current?.contains(active)
    ) {
      openerRef.current = active;
    }
    return () => {
      const opener = openerRef.current;
      if (opener?.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [chunks, setChunks] = useState<NotebookChunkHit[]>([]);
  const [chunksLoading, setChunksLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const isUploadedPdf = Boolean(
    source?.file_handle &&
    (source.mime_type === "application/pdf" ||
      source.title.toLowerCase().endsWith(".pdf")),
  );

  // Move focus and scroll into view when opening a new citation.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    el.scrollIntoView({ block: "nearest" });
    el.focus({ preventScroll: true });
  }, [citation.chunk_id, citation.index]);

  useEffect(() => {
    setPdfBlob(null);
    setPdfError(null);
    if (!isUploadedPdf || !source?.file_handle || !access) return;
    let active = true;
    const controller = new AbortController();
    setPdfLoading(true);
    void access
      .download(source.file_handle, controller.signal)
      .then(
        (blob) => {
          if (active) setPdfBlob(blob);
        },
        (reason: unknown) => {
          if (active && !controller.signal.aborted) {
            setPdfError(errorMessage(reason));
          }
        },
      )
      .finally(() => {
        if (active) setPdfLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [isUploadedPdf, source?.file_handle, access]);

  // Load surrounding context chunks for non-PDF sources, or as a fallback when
  // an uploaded PDF blob is unavailable or fails to load.
  const shouldLoadChunks = !isUploadedPdf || !access || pdfError !== null;
  useEffect(() => {
    setChunks([]);
    if (!readSourceChunks || !shouldLoadChunks) return;
    let live = true;
    setChunksLoading(true);
    void readSourceChunks({ aroundChunkId: citation.chunk_id, window: 1 })
      .then((res) => {
        if (live && res) setChunks(res.chunks);
      })
      .finally(() => {
        if (live) setChunksLoading(false);
      });
    return () => {
      live = false;
    };
  }, [citation.chunk_id, shouldLoadChunks, readSourceChunks]);

  const location =
    citation.page !== undefined
      ? t("Page {page}", { page: citation.page })
      : citation.line_start !== undefined &&
          citation.line_end !== undefined &&
          citation.line_end !== citation.line_start
        ? t("Lines {start}-{end}", {
            start: citation.line_start,
            end: citation.line_end,
          })
        : citation.line_start !== undefined
          ? t("Line {line}", { line: citation.line_start })
          : null;

  const listPos = citationList.findIndex(
    (c) => c.chunk_id === citation.chunk_id && c.index === citation.index,
  );
  const showStepper =
    citationList.length > 1 && listPos !== -1 && onStepCitation;

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (expanded) setExpanded(false);
      else onClose();
    }
  };

  const safeUrl = safeExternalUrl(source?.source_url);
  const renderBody = (inModal: boolean) => (
    <>
      <blockquote className={styles.quote}>{citation.quote}</blockquote>
      {safeUrl ? (
        <p className={styles.urlLine}>
          <GlobeIcon size={13} />
          <a href={safeUrl} target="_blank" rel="noopener noreferrer">
            {safeUrl}
          </a>
        </p>
      ) : null}
      {isUploadedPdf ? (
        <div className={inModal ? styles.modalPreviewBox : styles.previewBox}>
          {pdfLoading ? (
            <p className={styles.status}>{t("Loading preview…")}</p>
          ) : pdfError ? (
            <p className={styles.error} role="alert">
              {pdfError}
            </p>
          ) : pdfBlob ? (
            <Suspense
              fallback={
                <p className={styles.status}>{t("Loading preview…")}</p>
              }
            >
              <PdfPreview
                blob={pdfBlob}
                name={source?.title ?? citation.source_title}
                targetPage={citation.page}
                highlightQuote={citation.quote}
                showBanner={false}
                fullScreen={inModal}
                onExpand={inModal ? undefined : () => setExpanded(true)}
              />
            </Suspense>
          ) : null}
        </div>
      ) : null}
      {shouldLoadChunks && chunksLoading ? (
        <p className={styles.status}>{t("Loading source context…")}</p>
      ) : shouldLoadChunks && chunks.length > 0 ? (
        <div
          className={inModal ? styles.modalContextBox : styles.contextBox}
          aria-label={t("Surrounding source context")}
        >
          {chunks.map((chunk) => {
            const isTarget = chunk.chunk_id === citation.chunk_id;
            const locLabel =
              chunk.page !== undefined
                ? t("p. {page}", { page: chunk.page })
                : chunk.line_start !== undefined && chunk.line_end !== undefined
                  ? t("Lines {start}-{end}", {
                      start: chunk.line_start,
                      end: chunk.line_end,
                    })
                  : chunk.line_start !== undefined
                    ? t("Line {line}", { line: chunk.line_start })
                    : null;
            return (
              <article
                key={chunk.chunk_id}
                className={`${styles.chunkBlock}${isTarget ? ` ${styles.chunkActive}` : ""}`}
              >
                <div className={styles.chunkMeta}>
                  {chunk.section_heading ? (
                    <strong>{chunk.section_heading}</strong>
                  ) : null}
                  {locLabel ? <span>{locLabel}</span> : null}
                </div>
                <pre className={styles.chunkText}>
                  {isTarget
                    ? renderHighlightedChunk(chunk.text, citation.quote)
                    : chunk.text}
                </pre>
              </article>
            );
          })}
        </div>
      ) : null}
    </>
  );

  return (
    <>
      <section
        ref={rootRef}
        tabIndex={-1}
        className={styles.verifier}
        aria-label={t("Citation verification")}
        onKeyDown={onKeyDown}
      >
        <header className={styles.header}>
          <div className={styles.heading}>
            <span className={styles.badge}>[{citation.index}]</span>
            <strong className={styles.title}>{citation.source_title}</strong>
            {location ? <span className={styles.loc}>{location}</span> : null}
            <SensitivityBadge label={source?.sensitivity_label} compact />
          </div>
          <div className={styles.controls}>
            {showStepper ? (
              <div
                className={styles.stepper}
                role="group"
                aria-label={t("Navigate citations")}
              >
                <button
                  type="button"
                  className={styles.stepBtn}
                  aria-label={t("Previous citation")}
                  data-tip={t("Previous citation")}
                  data-tip-side="bottom"
                  onClick={() => onStepCitation(-1)}
                >
                  ‹
                </button>
                <span className={styles.stepCount}>
                  {listPos + 1}/{citationList.length}
                </span>
                <button
                  type="button"
                  className={styles.stepBtn}
                  aria-label={t("Next citation")}
                  data-tip={t("Next citation")}
                  data-tip-side="bottom"
                  onClick={() => onStepCitation(1)}
                >
                  ›
                </button>
              </div>
            ) : null}
            <button
              type="button"
              className={styles.close}
              aria-label={t("Expand reader")}
              data-tip={t("Expand reader")}
              data-tip-side="bottom"
              onClick={() => setExpanded(true)}
            >
              <ExpandIcon size={13} />
            </button>
            <button type="button" className={styles.close} onClick={onClose}>
              {t("Close")}
            </button>
          </div>
        </header>
        {renderBody(false)}
      </section>

      {expanded ? (
        <ModalSurface
          backdropClassName={styles.modalBackdrop!}
          dialogClassName={styles.modalDialog!}
          labelledBy={modalTitleId}
          closeOnBackdrop
          onEscape={() => setExpanded(false)}
        >
          <header className={styles.modalHeader}>
            <div className={styles.heading}>
              <span className={styles.badge}>[{citation.index}]</span>
              <h2 id={modalTitleId} className={styles.modalTitle}>
                {citation.source_title}
              </h2>
              {location ? <span className={styles.loc}>{location}</span> : null}
              <SensitivityBadge label={source?.sensitivity_label} compact />
            </div>
            <button
              type="button"
              className={styles.close}
              onClick={() => setExpanded(false)}
            >
              {t("Close")}
            </button>
          </header>
          <div className={styles.modalBody}>{renderBody(true)}</div>
        </ModalSurface>
      ) : null}
    </>
  );
}
