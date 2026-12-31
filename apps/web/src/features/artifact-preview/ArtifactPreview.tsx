import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { downloadBlob } from "../../shared/download-text.ts";
import { errorMessage } from "../../shared/errors.ts";
import { ExpandIcon } from "../../ui/Icon.tsx";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { formatAttachmentSize } from "../timeline/attachments.ts";
import {
  artifactExtension,
  artifactKind,
  isTextArtifact,
  mediaMime,
  type ArtifactKind,
} from "./artifact-kind.ts";
import {
  DocumentFullscreenModal,
  type FullscreenDocumentKind,
} from "./DocumentFullscreenModal.tsx";
import { TextPreview } from "./TextPreview.tsx";
import { sanitizedSvgBlob } from "./image-lightbox-view.ts";
import styles from "./ArtifactPreview.module.css";

const ImageLightbox = lazy(() =>
  import("./ImageLightbox.tsx").then((module) => ({
    default: module.ImageLightbox,
  })),
);

const MarkdownBody = lazy(() =>
  import("../markdown/MarkdownBody.tsx").then((module) => ({
    default: module.MarkdownBody,
  })),
);
const CodeBlock = lazy(() =>
  import("../markdown/CodeBlock.tsx").then((module) => ({
    default: module.CodeBlock,
  })),
);
const StructuredPreview = lazy(() => import("./StructuredPreview.tsx"));

const PptxPreview = lazy(() => import("./PptxPreview.tsx"));
const XlsxPreview = lazy(() => import("./XlsxPreview.tsx"));
const DocxPreview = lazy(() => import("./DocxPreview.tsx"));
const DesignCraftPreview = lazy(() => import("./DesignCraftPreview.tsx"));
const PdfPreview = lazy(() =>
  import("./PdfPreview.tsx").then((module) => ({
    default: module.PdfPreview,
  })),
);
const CsvPreview = lazy(() =>
  import("./CsvPreview.tsx").then((module) => ({
    default: module.CsvPreview,
  })),
);
const SandboxPreview = lazy(() =>
  import("./SandboxPreview.tsx").then((module) => ({
    default: module.SandboxPreview,
  })),
);

const MARKDOWN_PAGE_CHARACTERS = 500_000;
const CODE_PAGE_CHARACTERS = 120_000;
/** Shared with the transcript thumbnail, which drops itself on the same failure. */
export const BROKEN_IMAGE =
  "This image can't be shown. The file may be damaged; download it to check.";
const MAX_AUTOMATIC_PREVIEW_BYTES = 50 * 1024 * 1024;
const MAX_TEXT_PREVIEW_BYTES = 10 * 1024 * 1024;

function previewLimit(kind: ArtifactKind) {
  return isTextArtifact(kind) || kind === "html" || kind === "svg"
    ? MAX_TEXT_PREVIEW_BYTES
    : MAX_AUTOMATIC_PREVIEW_BYTES;
}

export interface ArtifactPreviewProps {
  /** Display name and download filename. */
  name: string;
  /** Used inside an attachment row that already owns the file chrome. */
  embedded?: boolean | undefined;
  kind?: ArtifactKind | undefined;
  /** Tool-written workspace files use the 32 MiB session reader limit. */
  workspaceFile?: boolean;
  /** Authenticated server path, when the artifact has one. */
  path?: string;
  /** Text supplied by task/artifact/read. Binary documents use loadBlob instead. */
  text?: string | undefined;
  /** Server-listed size, when known; avoids fetching oversized previews. */
  sizeBytes?: number | undefined;
  /** Size lookup is still in flight; defer the byte transfer. */
  sizePending?: boolean;
  /** Delivered REST blobs must have an authoritative size before preview. */
  sizeRequired?: boolean;
  /** No exact size, but the server's reader refused it as larger than this. */
  largerThanBytes?: number | undefined;
  hasMore?: boolean;
  onLoadMore?: () => void;
  loadBlob?: (signal?: AbortSignal) => Promise<Blob>;
  /** Optional unbounded save route, separate from the bounded preview reader. */
  downloadBlob?: (signal?: AbortSignal) => Promise<Blob>;
  /** False only when the actual server route cannot save this file. */
  downloadAvailable?: boolean | undefined;
  /** Optional host integration; hidden until the server offers a real reveal action. */
  onReveal?: (path: string) => void;
  /** Increment to open full-screen view automatically once preview data is ready. */
  fullscreenRequest?: number | undefined;
  /** Suppress the secondary embedded action bar when the host card renders its own actions. */
  hideEmbeddedActions?: boolean | undefined;
}

export function ArtifactPreview(props: ArtifactPreviewProps) {
  const t = useUiText();
  const reference = props.path ?? props.name;
  const kind =
    props.kind ??
    (artifactExtension(reference) === "" && props.text !== undefined
      ? "text"
      : artifactKind(reference));
  const textKind = isTextArtifact(kind);
  const documentLimit = previewLimit(kind);
  const previewSizeLimit = props.workspaceFile
    ? Math.min(32 * 1024 * 1024, documentLimit)
    : documentLimit;
  const needsBlob =
    kind !== "unsupported" && (!textKind || props.text === undefined);
  const oversizedByMetadata =
    (kind !== "unsupported" &&
      props.sizeBytes !== undefined &&
      props.sizeBytes > previewSizeLimit) ||
    (needsBlob &&
      props.sizeBytes === undefined &&
      props.largerThanBytes !== undefined);
  const waitingForSize = needsBlob && props.sizePending === true;
  const sizeUnknown =
    needsBlob &&
    props.sizeRequired === true &&
    props.sizeBytes === undefined &&
    !waitingForSize;
  const shouldFetch =
    needsBlob && !oversizedByMetadata && !waitingForSize && !sizeUnknown;
  const [blob, setBlob] = useState<Blob>();
  const [loadedText, setLoadedText] = useState<string>();
  const [badEncoding, setBadEncoding] = useState(false);
  const [loading, setLoading] = useState(shouldFetch || waitingForSize);
  const [error, setError] = useState<unknown>(null);
  // N90: a failed download is not a failed preview; it retries the download.
  const [downloadError, setDownloadError] = useState<unknown>(null);
  const [retry, setRetry] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [copyState, setCopyState] = useState<"copied" | "failed" | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [documentFullscreenOpen, setDocumentFullscreenOpen] = useState(false);
  const [pdfPage, setPdfPage] = useState(1);
  const [docxPage, setDocxPage] = useState(1);
  const [xlsxSheet, setXlsxSheet] = useState(0);
  const [htmlInteractive, setHtmlInteractive] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [lightboxPreparing, setLightboxPreparing] = useState(false);
  const [lightboxError, setLightboxError] = useState<string | null>(null);
  const [imageBroken, setImageBroken] = useState(false);
  const loadBlobRef = useRef(props.loadBlob);
  loadBlobRef.current = props.loadBlob;
  const hasLoader = Boolean(props.loadBlob);

  useEffect(() => {
    setLightboxOpen(false);
    setDocumentFullscreenOpen(false);
    setPdfPage(1);
    setDocxPage(1);
    setXlsxSheet(0);
    setHtmlInteractive(false);
    setImageBroken(false);
  }, [reference]);

  useEffect(() => {
    if (!lightboxOpen || !blob || (kind !== "image" && kind !== "svg")) {
      setLightboxSrc(null);
      setLightboxPreparing(false);
      setLightboxError(null);
      return;
    }
    if (kind === "image") {
      const url = URL.createObjectURL(
        blob.slice(0, blob.size, imageMime(props.name)),
      );
      setLightboxSrc(url);
      setLightboxPreparing(false);
      setLightboxError(null);
      return () => URL.revokeObjectURL(url);
    }
    let current = true;
    let url: string | null = null;
    setLightboxSrc(null);
    setLightboxPreparing(true);
    setLightboxError(null);
    void blob.text().then(
      (source) => {
        if (!current) return;
        const svgBlob = sanitizedSvgBlob(source);
        if (!svgBlob) {
          setLightboxError(t(BROKEN_IMAGE));
          setLightboxPreparing(false);
          return;
        }
        url = URL.createObjectURL(svgBlob);
        setLightboxSrc(url);
        setLightboxPreparing(false);
      },
      (reason: unknown) => {
        if (!current) return;
        setLightboxError(errorMessage(reason));
        setLightboxPreparing(false);
      },
    );
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [blob, kind, lightboxOpen, props.name, t]);

  useEffect(() => {
    if (waitingForSize) {
      setLoading(true);
      return;
    }
    if (oversizedByMetadata || sizeUnknown || !shouldFetch || !hasLoader) {
      setLoading(false);
      return;
    }
    const abort = new AbortController();
    setLoading(true);
    setError(null);
    setBlob(undefined);
    setLoadedText(undefined);
    setBadEncoding(false);
    void loadBlobRef.current!(abort.signal)
      .then(async (value) => {
        let source: string | undefined;
        let invalid = false;
        if (textKind && value.size <= MAX_TEXT_PREVIEW_BYTES) {
          if (kind === "text" || kind === "json" || kind === "yaml") {
            const bytes = new Uint8Array(await value.arrayBuffer());
            const encoding =
              bytes[0] === 255 && bytes[1] === 254
                ? "utf-16le"
                : bytes[0] === 254 && bytes[1] === 255
                  ? "utf-16be"
                  : "utf-8";
            try {
              source = new TextDecoder(encoding, { fatal: true }).decode(bytes);
            } catch {
              invalid = true;
            }
          } else source = await value.text();
        }
        if (abort.signal.aborted) return;
        setBadEncoding(invalid);
        setLoadedText(source);
        setBlob(value);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (abort.signal.aborted) return;
        setError(reason ?? "preview failed");
        setLoading(false);
      });
    return () => abort.abort();
  }, [
    shouldFetch,
    hasLoader,
    retry,
    reference,
    kind,
    textKind,
    oversizedByMetadata,
    waitingForSize,
    sizeUnknown,
  ]);

  const download = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      const value = props.downloadBlob
        ? await props.downloadBlob()
        : (blob ??
          (props.text !== undefined && !props.hasMore
            ? new Blob([props.text], { type: "text/plain;charset=utf-8" })
            : await props.loadBlob?.()));
      if (!value) return;
      saveArtifact(value, props.name);
    } catch (reason) {
      setDownloadError(reason ?? "download failed");
    } finally {
      setDownloading(false);
    }
  };

  const copyPath = async () => {
    if (!props.path) return;
    try {
      await navigator.clipboard.writeText(props.path);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  const oversized =
    error !== null && errorMessage(error).includes("workspace_file_too_large");
  const resolvedText = props.text ?? loadedText;
  const isImageLightboxKind = kind === "image" || kind === "svg";
  const isDocumentFullscreenKind =
    kind === "markdown" ||
    kind === "pdf" ||
    kind === "html" ||
    kind === "xlsx" ||
    kind === "docx";
  const canImageLightbox =
    isImageLightboxKind &&
    Boolean(blob) &&
    !loading &&
    !oversizedByMetadata &&
    !oversized &&
    !sizeUnknown &&
    !imageBroken &&
    (!blob || blob.size <= previewLimit(kind));
  const canDocumentFullscreen =
    isDocumentFullscreenKind &&
    !loading &&
    !oversizedByMetadata &&
    !oversized &&
    !sizeUnknown &&
    !badEncoding &&
    error === null &&
    (kind === "markdown"
      ? resolvedText !== undefined
      : Boolean(blob) && (!blob || blob.size <= previewLimit(kind)));
  const canFullScreen = canImageLightbox || canDocumentFullscreen;
  const handledFullscreenRequestRef = useRef(0);
  useEffect(() => {
    const req = props.fullscreenRequest ?? 0;
    if (req <= 0 || req === handledFullscreenRequestRef.current) return;
    if (canImageLightbox) {
      handledFullscreenRequestRef.current = req;
      setLightboxOpen(true);
    } else if (canDocumentFullscreen) {
      handledFullscreenRequestRef.current = req;
      setDocumentFullscreenOpen(true);
    }
  }, [props.fullscreenRequest, canImageLightbox, canDocumentFullscreen]);
  const openFullScreen = () => {
    if (canImageLightbox) setLightboxOpen(true);
    else if (canDocumentFullscreen) setDocumentFullscreenOpen(true);
  };
  const canDownload =
    props.downloadAvailable !== false &&
    (props.downloadBlob
      ? true
      : oversized
        ? false
        : props.loadBlob
          ? true
          : textKind && props.text !== undefined && !props.hasMore);
  let content: ReactNode;
  if (loading) {
    content = (
      <div className={styles.message} role="status">
        {t("Loading preview…")}
      </div>
    );
  } else if (
    oversizedByMetadata &&
    props.sizeBytes === undefined &&
    props.largerThanBytes !== undefined
  ) {
    content = (
      <div className={styles.message}>
        {t(
          "This file is larger than {size}, too large to preview here. Download it to open it in another app.",
          { size: formatAttachmentSize(props.largerThanBytes) },
        )}
      </div>
    );
  } else if (oversizedByMetadata || oversized) {
    content = (
      <div className={styles.message}>
        {t(
          "This file is too large for safe inline preview. Download it to open it in another app.",
        )}
      </div>
    );
  } else if (sizeUnknown) {
    content = (
      <div className={styles.message}>
        {t(
          "This file's size couldn't be verified. Download it to open it in another app.",
        )}
      </div>
    );
  } else if (shouldFetch && !props.loadBlob) {
    content = (
      <div className={styles.message} role="status">
        {t("This server can't read the file for preview.")}
      </div>
    );
  } else if (badEncoding) {
    content = (
      <div className={styles.message} role="status">
        {t(
          "This text encoding could not be read. Download the original file to open it.",
        )}
      </div>
    );
  } else if (shouldFetch && !blob) {
    content = null;
  } else {
    content = (
      <Suspense
        fallback={
          <div className={styles.message} role="status">
            {t("Loading preview…")}
          </div>
        }
      >
        <ArtifactBody
          key={reference}
          kind={kind}
          name={props.name}
          extension={artifactExtension(reference)}
          text={resolvedText}
          blob={blob}
          hasMore={props.hasMore}
          onLoadMore={props.onLoadMore}
          pdfPage={pdfPage}
          onPdfPageChange={setPdfPage}
          docxPage={docxPage}
          onDocxPageChange={setDocxPage}
          xlsxSheet={xlsxSheet}
          onXlsxSheetChange={setXlsxSheet}
          onExpandDocument={
            canDocumentFullscreen
              ? () => setDocumentFullscreenOpen(true)
              : undefined
          }
          htmlInteractive={htmlInteractive}
          onHtmlInteractiveChange={setHtmlInteractive}
          onOpenLightbox={() => setLightboxOpen(true)}
          onImageBroken={setImageBroken}
        />
      </Suspense>
    );
  }

  return (
    <section
      className={
        props.embedded ? `${styles.preview} ${styles.embedded}` : styles.preview
      }
      aria-label={t("Preview {name}", { name: props.name })}
      data-artifact-kind={kind}
    >
      {props.embedded ? null : (
        <header className={styles.header}>
          <div className={styles.identity}>
            <strong title={props.name} translate="no">
              {props.name}
            </strong>
            <span>
              {artifactExtension(reference).toUpperCase() || t("File")}
            </span>
          </div>
          <div className={styles.actions}>
            {canFullScreen ? (
              <button
                type="button"
                className="button button-sm"
                aria-haspopup="dialog"
                aria-label={t("View {name} full screen", { name: props.name })}
                data-tip={t("Full screen")}
                data-tip-side="bottom"
                data-artifact-fullscreen-trigger=""
                onClick={openFullScreen}
              >
                <ExpandIcon size={13} />
                {t("Full screen")}
              </button>
            ) : null}
            {props.path && props.onReveal ? (
              <button
                type="button"
                className="button button-sm"
                onClick={() => props.onReveal?.(props.path!)}
              >
                {t("Show in folder")}
              </button>
            ) : null}
            {props.path ? (
              <button
                type="button"
                className="button button-sm"
                onClick={() => void copyPath()}
              >
                {copyState === "copied" ? t("Path copied") : t("Copy path")}
              </button>
            ) : null}
            {/* Focus must survive the download: disabling the focused button
                mid-download drops focus to <body> (T-0822). Re-entry is
                guarded inside download() instead. */}
            <button
              type="button"
              className="button button-sm"
              disabled={!canDownload}
              onClick={() => void download()}
            >
              {downloading ? t("Downloading…") : t("Download")}
            </button>
          </div>
        </header>
      )}
      {copyState === "copied" ? (
        <span className={styles.srOnly} role="status" aria-live="polite">
          {t("File path copied to clipboard.")}
        </span>
      ) : copyState === "failed" ? (
        <ErrorNotice
          compact
          className={styles.error}
          title={t("Could not copy the path.")}
          next={t(
            "This browser did not allow it. Select the path and copy it manually.",
          )}
        />
      ) : null}
      {error !== null ? (
        <ErrorNotice
          compact
          className={styles.error}
          title={t("This preview could not be loaded.")}
          next={t("Try again, or download the file to open it elsewhere.")}
          error={error}
          onRetry={
            props.loadBlob && shouldFetch
              ? () => setRetry((value) => value + 1)
              : undefined
          }
        />
      ) : null}
      {downloadError !== null ? (
        <ErrorNotice
          compact
          className={styles.error}
          title={t("The download did not finish.")}
          next={t("Nothing was saved. Try again.")}
          error={downloadError}
          onRetry={() => void download()}
        />
      ) : null}
      {props.embedded &&
      !props.hideEmbeddedActions &&
      (props.path || canFullScreen) ? (
        <div className={`${styles.actions} ${styles.embeddedActions}`}>
          {canFullScreen ? (
            <button
              type="button"
              className="button button-sm"
              aria-haspopup="dialog"
              aria-label={t("View {name} full screen", { name: props.name })}
              data-tip={t("Full screen")}
              data-tip-side="bottom"
              data-artifact-fullscreen-trigger=""
              onClick={openFullScreen}
            >
              <ExpandIcon size={13} />
              {t("Full screen")}
            </button>
          ) : null}
          {props.path ? (
            <button
              type="button"
              className="button button-sm"
              onClick={() => void copyPath()}
            >
              {copyState === "copied" ? t("Path copied") : t("Copy path")}
            </button>
          ) : null}
        </div>
      ) : null}
      <div className={styles.body}>{content}</div>
      {lightboxOpen ? (
        <Suspense fallback={null}>
          <ImageLightbox
            src={lightboxSrc}
            name={props.name}
            svgSurface={kind === "svg"}
            loading={lightboxPreparing}
            loadError={lightboxError}
            canDownload={canDownload}
            downloading={downloading}
            downloadError={
              downloadError === null ? null : errorMessage(downloadError)
            }
            onDownload={() => void download()}
            onClose={() => setLightboxOpen(false)}
          />
        </Suspense>
      ) : null}
      {documentFullscreenOpen && canDocumentFullscreen ? (
        <DocumentFullscreenModal
          name={props.name}
          badge={
            artifactExtension(reference).toUpperCase() ||
            (kind === "markdown" ? "MD" : kind.toUpperCase())
          }
          path={props.path}
          kind={kind as FullscreenDocumentKind}
          copyState={copyState}
          onCopyPath={props.path ? () => void copyPath() : undefined}
          canDownload={canDownload}
          downloading={downloading}
          onDownload={() => void download()}
          onClose={() => setDocumentFullscreenOpen(false)}
        >
          <Suspense
            fallback={
              <div className={styles.message} role="status">
                {t("Loading preview…")}
              </div>
            }
          >
            {kind === "markdown" ? (
              <PaginatedText
                key={`fs:${reference}`}
                kind="markdown"
                extension={artifactExtension(reference)}
                text={resolvedText ?? ""}
                hasMore={Boolean(props.hasMore)}
                {...(props.onLoadMore ? { onLoadMore: props.onLoadMore } : {})}
                emptyLabel={t("No text content.")}
                tocScopeId={`fs-${reference}`}
                fullScreen
              />
            ) : kind === "pdf" && blob ? (
              <PdfPreview
                blob={blob}
                name={props.name}
                targetPage={pdfPage}
                onPageChange={setPdfPage}
                fullScreen
              />
            ) : kind === "html" && blob ? (
              <SandboxPreview
                blob={blob}
                name={props.name}
                svg={false}
                interactive={htmlInteractive}
                onInteractiveChange={setHtmlInteractive}
                fullScreen
              />
            ) : kind === "xlsx" && blob ? (
              <XlsxPreview
                blob={blob}
                name={props.name}
                activeSheet={xlsxSheet}
                onSheetChange={setXlsxSheet}
                fullScreen
              />
            ) : kind === "docx" && blob ? (
              <DocxPreview
                blob={blob}
                name={props.name}
                targetPage={docxPage}
                onPageChange={setDocxPage}
                fullScreen
              />
            ) : null}
          </Suspense>
        </DocumentFullscreenModal>
      ) : null}
    </section>
  );
}

function ArtifactBody({
  kind,
  name,
  extension,
  text,
  blob,
  hasMore = false,
  onLoadMore,
  pdfPage,
  onPdfPageChange,
  docxPage,
  onDocxPageChange,
  xlsxSheet,
  onXlsxSheetChange,
  onExpandDocument,
  htmlInteractive,
  onHtmlInteractiveChange,
  onOpenLightbox,
  onImageBroken,
}: {
  kind: ArtifactKind;
  name: string;
  extension: string;
  text?: string | undefined;
  blob?: Blob | undefined;
  hasMore?: boolean | undefined;
  onLoadMore?: (() => void) | undefined;
  pdfPage: number;
  onPdfPageChange: (page: number) => void;
  docxPage: number;
  onDocxPageChange: (page: number) => void;
  xlsxSheet: number;
  onXlsxSheetChange: (sheet: number) => void;
  onExpandDocument?: (() => void) | undefined;
  htmlInteractive: boolean;
  onHtmlInteractiveChange: (interactive: boolean) => void;
  onOpenLightbox: () => void;
  onImageBroken: (broken: boolean) => void;
}) {
  const t = useUiText();
  if (blob && blob.size > previewLimit(kind)) {
    return (
      <div className={styles.message}>
        {t(
          "This file is too large for safe inline preview. Download it to open it in another app.",
        )}
      </div>
    );
  }
  if (kind === "unsupported") {
    return (
      <div className={styles.message}>
        <p>{t("This file type doesn't have an inline preview.")}</p>
        <p>{t("Download it to open it in another app.")}</p>
      </div>
    );
  }
  if ((kind === "audio" || kind === "video") && blob)
    return (
      <MediaPreview blob={blob} kind={kind} name={name} extension={extension} />
    );
  if (kind === "json" || kind === "yaml" || kind === "text") {
    return (
      <>
        {text ? (
          kind === "text" ? (
            <TextPreview text={text} partial={hasMore} />
          ) : (
            <StructuredPreview text={text} format={kind} partial={hasMore} />
          )
        ) : (
          <div className={styles.message}>{t("No text content.")}</div>
        )}
        {hasMore && onLoadMore && (
          <button
            type="button"
            className={styles.loadMore}
            onClick={onLoadMore}
          >
            {t("Load more artifact")}
          </button>
        )}
      </>
    );
  }
  if (kind === "pptx" && blob) return <PptxPreview blob={blob} />;
  if (kind === "xlsx" && blob) {
    return (
      <XlsxPreview
        blob={blob}
        name={name}
        activeSheet={xlsxSheet}
        onSheetChange={onXlsxSheetChange}
        onExpand={onExpandDocument}
      />
    );
  }
  if (kind === "docx" && blob) {
    return (
      <DocxPreview
        blob={blob}
        name={name}
        targetPage={docxPage}
        onPageChange={onDocxPageChange}
        onExpand={onExpandDocument}
      />
    );
  }
  if (kind === "designcraft" && blob)
    return <DesignCraftPreview blob={blob} name={name} />;
  if (kind === "pdf" && blob) {
    return (
      <PdfPreview
        blob={blob}
        name={name}
        targetPage={pdfPage}
        onPageChange={onPdfPageChange}
        onExpand={onExpandDocument}
      />
    );
  }
  if (kind === "csv" && blob) return <CsvPreview blob={blob} />;
  if (kind === "image" && blob)
    return (
      <ImagePreview
        blob={blob}
        name={name}
        onOpenLightbox={onOpenLightbox}
        onBrokenChange={onImageBroken}
      />
    );
  if ((kind === "html" || kind === "svg") && blob) {
    return (
      <SandboxPreview
        blob={blob}
        name={name}
        svg={kind === "svg"}
        interactive={kind === "html" ? htmlInteractive : undefined}
        onInteractiveChange={
          kind === "html" ? onHtmlInteractiveChange : undefined
        }
      />
    );
  }
  return (
    <PaginatedText
      kind={kind}
      extension={extension}
      text={text ?? ""}
      hasMore={hasMore}
      {...(onLoadMore ? { onLoadMore } : {})}
      emptyLabel={t("No text content.")}
    />
  );
}

function PaginatedText({
  kind,
  extension,
  text,
  hasMore,
  onLoadMore,
  emptyLabel,
  tocScopeId,
  fullScreen = false,
}: {
  kind: ArtifactKind;
  extension: string;
  text: string;
  hasMore: boolean;
  onLoadMore?: () => void;
  emptyLabel: string;
  tocScopeId?: string | undefined;
  fullScreen?: boolean | undefined;
}) {
  const t = useUiText();
  const pageCharacters =
    kind === "markdown" ? MARKDOWN_PAGE_CHARACTERS : CODE_PAGE_CHARACTERS;
  const [limit, setLimit] = useState(pageCharacters);
  const visible = text.slice(0, limit);
  const localMore = text.length > visible.length;
  if (!text && !hasMore) {
    return <div className={styles.message}>{emptyLabel}</div>;
  }
  return (
    <div
      className={
        kind === "markdown" && !fullScreen
          ? `${styles.textPage} ${styles.markdownPage}`
          : styles.textPage
      }
    >
      {kind === "markdown" ? (
        <MarkdownBody text={visible} tocScopeId={tocScopeId} />
      ) : (
        <CodeBlock
          code={visible}
          {...(extension ? { language: extension } : {})}
        />
      )}
      {localMore || (hasMore && onLoadMore) ? (
        <div className={styles.loadMoreRow}>
          <button
            className={styles.loadMore}
            type="button"
            onClick={() => {
              if (localMore) setLimit((value) => value + pageCharacters);
              else onLoadMore?.();
            }}
          >
            {localMore ? t("Show more") : t("Load more artifact")}
          </button>
          {localMore ? (
            <button
              className={styles.loadMore}
              type="button"
              onClick={() => setLimit(text.length)}
            >
              {t("Show all")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function MediaPreview({
  blob,
  kind,
  name,
  extension,
}: {
  blob: Blob;
  kind: "audio" | "video";
  name: string;
  extension: string;
}) {
  const t = useUiText();
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState<string>();
  const type = /^(audio|video)\//i.test(blob.type)
    ? blob.type
    : mediaMime(extension);
  useEffect(() => {
    const url = URL.createObjectURL(blob.slice(0, blob.size, type));
    setUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [blob, type]);
  if (!url)
    return (
      <div className={styles.message} role="status">
        {t("Loading preview…")}
      </div>
    );
  if (failed === url)
    return (
      <div className={styles.message} role="status">
        {t(
          "This browser couldn't play the file. Download it to open it in a media player.",
        )}
      </div>
    );
  const Player = type?.startsWith("video/")
    ? "video"
    : type?.startsWith("audio/")
      ? "audio"
      : kind;
  return (
    <Player
      key={url}
      src={url}
      controls
      playsInline
      preload="metadata"
      aria-label={name}
      className={styles.player}
      onError={() => setFailed(url)}
    />
  );
}

function ImagePreview({
  blob,
  name,
  onOpenLightbox,
  onBrokenChange,
}: {
  blob: Blob;
  name: string;
  onOpenLightbox: () => void;
  onBrokenChange: (broken: boolean) => void;
}) {
  const t = useUiText();
  const [url, setUrl] = useState<string>();
  const [broken, setBroken] = useState(false);
  const [size, setSize] = useState({ width: 1200, height: 900 });
  useEffect(() => {
    const next = URL.createObjectURL(blob.slice(0, blob.size, imageMime(name)));
    setUrl(next);
    setBroken(false);
    onBrokenChange(false);
    return () => URL.revokeObjectURL(next);
  }, [blob, name, onBrokenChange]);
  if (broken) {
    return (
      <div className={styles.message} role="status">
        {t(BROKEN_IMAGE)}
      </div>
    );
  }
  if (!url) {
    return (
      <div className={styles.message} role="status">
        {t("Loading preview…")}
      </div>
    );
  }
  return (
    <div className={styles.imagePage}>
      <button
        type="button"
        className={styles.imageTrigger}
        aria-haspopup="dialog"
        aria-label={t("View {name} full screen", { name })}
        onClick={onOpenLightbox}
      >
        <img
          src={url}
          alt={name}
          width={size.width}
          height={size.height}
          decoding="async"
          onLoad={(event) => {
            const image = event.currentTarget;
            setSize({ width: image.naturalWidth, height: image.naturalHeight });
          }}
          onError={() => {
            setBroken(true);
            onBrokenChange(true);
          }}
        />
      </button>
    </div>
  );
}

function saveArtifact(blob: Blob, name: string) {
  downloadBlob(blob, name.split(/[\\/]/).at(-1) || "file");
}

function imageMime(name: string): string {
  const extension = artifactExtension(name);
  if (extension === "jpg") return "image/jpeg";
  if (extension === "ico") return "image/x-icon";
  return `image/${extension}`;
}
