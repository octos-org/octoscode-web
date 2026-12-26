import { lazy, Suspense, useEffect, useState } from "react";
import type {
  CitationRef,
  NotebookSourceRecord,
} from "@octos-org/octoscode-client/protocol";
import { errorMessage } from "../../shared/errors.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import styles from "./SourceVerifier.module.css";

const PdfPreview = lazy(() =>
  import("../artifact-preview/PdfPreview.tsx").then((module) => ({
    default: module.PdfPreview,
  })),
);

interface SourceVerifierProps {
  citation: CitationRef;
  source: NotebookSourceRecord | undefined;
  access: AttachmentAccess | null;
  onClose: () => void;
}

/**
 * Verifies a clicked `[N]` citation by showing its exact verbatim quote and,
 * when backed by an uploaded PDF, rendering the real page via `PdfPreview`.
 */
export function SourceVerifier({
  citation,
  source,
  access,
  onClose,
}: SourceVerifierProps) {
  const t = useUiText();
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const isUploadedPdf = Boolean(
    source?.file_handle &&
    (source.mime_type === "application/pdf" ||
      source.title.toLowerCase().endsWith(".pdf")),
  );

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

  const location =
    citation.page !== undefined
      ? t("Page {page}", { page: citation.page })
      : citation.line_start !== undefined && citation.line_end !== undefined
        ? t("Lines {start}-{end}", {
            start: citation.line_start,
            end: citation.line_end,
          })
        : null;

  return (
    <section
      className={styles.verifier}
      aria-label={t("Citation verification")}
    >
      <header className={styles.header}>
        <div className={styles.heading}>
          <span className={styles.badge}>[{citation.index}]</span>
          <strong className={styles.title}>{citation.source_title}</strong>
          {location ? <span className={styles.loc}>{location}</span> : null}
        </div>
        <button type="button" className={styles.close} onClick={onClose}>
          {t("Close")}
        </button>
      </header>
      <blockquote className={styles.quote}>{citation.quote}</blockquote>
      {source?.source_url ? (
        <p className={styles.urlLine}>
          <a href={source.source_url} target="_blank" rel="noreferrer">
            {source.source_url}
          </a>
        </p>
      ) : null}
      {isUploadedPdf ? (
        <div className={styles.previewBox}>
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
              />
            </Suspense>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
