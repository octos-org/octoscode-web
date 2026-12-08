import {
  lazy,
  Suspense,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AttachmentAccessContext,
  type AttachmentAccess,
} from "./attachment-access.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import { downloadBlob } from "../../shared/download-text.ts";
import { errorMessage } from "../../shared/errors.ts";
import {
  ArtifactPreview,
  BROKEN_IMAGE,
} from "../artifact-preview/ArtifactPreview.tsx";
import {
  attachmentName,
  attachmentNameParts,
  formatAttachmentSize,
  isPreviewableImage,
  isWorkspaceUpload,
} from "./attachments.ts";
import { FileIcon } from "../../ui/Icon.tsx";
import styles from "./AttachmentList.module.css";

const ImageLightbox = lazy(() =>
  import("../artifact-preview/ImageLightbox.tsx").then((module) => ({
    default: module.ImageLightbox,
  })),
);

/** A message's delivered files: name, download, and an image preview. */
export function AttachmentList({
  media,
  workspaceFile = false,
  compareVersions,
}: {
  media: readonly string[];
  workspaceFile?: boolean;
  /** N84: resolves to a compare handler when a path has 2+ versions. */
  compareVersions?: ((path: string) => (() => void) | undefined) | undefined;
}) {
  const t = useUiText();
  const access = useContext(AttachmentAccessContext);
  return (
    <ul className={styles.attachments} aria-label={t("Attachments")}>
      {media.map((reference, index) => (
        <AttachmentItem
          key={`${index}:${reference}`}
          reference={reference}
          access={access}
          workspaceFile={workspaceFile || isWorkspaceUpload(reference)}
          onCompareVersions={compareVersions?.(reference)}
        />
      ))}
    </ul>
  );
}

function AttachmentItem({
  reference,
  access,
  workspaceFile,
  onCompareVersions,
}: {
  reference: string;
  access: AttachmentAccess | null;
  workspaceFile: boolean;
  onCompareVersions?: (() => void) | undefined;
}) {
  const t = useUiText();
  const name = attachmentName(reference);
  const nameParts = attachmentNameParts(reference);
  const image = isPreviewableImage(name);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [size, setSize] = useState<string | null>(null);
  const [sizeBytes, setSizeBytes] = useState<number | null>(null);
  const [largerThanBytes, setLargerThanBytes] = useState<number | null>(null);
  const [thumbnailBroken, setThumbnailBroken] = useState(false);
  const [sizeState, setSizeState] = useState<
    "pending" | "ready" | "unavailable"
  >(access?.describe ? "pending" : "unavailable");
  const [saveAvailable, setSaveAvailable] = useState(true);
  const [nearViewport, setNearViewport] = useState(false);
  const previewId = useId();
  const itemRef = useRef<HTMLLIElement>(null);
  const descriptionRef = useRef<{
    access: AttachmentAccess;
    reference: string;
    promise: ReturnType<NonNullable<AttachmentAccess["describe"]>>;
  } | null>(null);

  useLayoutEffect(() => {
    if (previewOpen) {
      // Expanding below a bottom-anchored transcript can otherwise push the
      // clicked card header under the top bar. Keep that header visible before paint.
      itemRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [previewOpen]);

  useEffect(() => {
    if (!image) return;
    const node = itemRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(
      (records) => {
        if (records.some((record) => record.isIntersecting)) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [image]);

  useEffect(() => {
    if (
      descriptionRef.current?.access === access &&
      descriptionRef.current.reference === reference &&
      sizeState === "ready" &&
      (sizeBytes !== null || saveAvailable === false)
    ) {
      return;
    }
    let current = true;
    const shouldDescribe =
      workspaceFile || previewOpen || (image && nearViewport);
    setSize(null);
    setSizeBytes(null);
    setLargerThanBytes(null);
    setSaveAvailable(true);
    setSizeState(
      access?.describe && shouldDescribe ? "pending" : "unavailable",
    );
    if (!access?.describe || !shouldDescribe) return;
    const pending =
      descriptionRef.current?.access === access &&
      descriptionRef.current.reference === reference
        ? descriptionRef.current.promise
        : access.describe(reference, workspaceFile);
    descriptionRef.current = { access, reference, promise: pending };
    pending.then(
      (info) => {
        if (!current) return;
        setSizeState("ready");
        setSaveAvailable(info?.saveAvailable !== false);
        if (info?.sizeBytes !== undefined) {
          setSize(formatAttachmentSize(info.sizeBytes));
          setSizeBytes(info.sizeBytes);
        } else if (info?.largerThanBytes !== undefined) {
          setLargerThanBytes(info.largerThanBytes);
        }
      },
      () => {
        if (current) {
          descriptionRef.current = null;
          setSizeState("unavailable");
        }
      },
    );
    return () => {
      current = false;
    };
  }, [access, reference, workspaceFile, previewOpen, image, nearViewport]);

  const legacyUnmeasuredImage = image && !workspaceFile && sizeBytes === null;

  // Load an image preview once it scrolls near the viewport, so a long
  // transcript does not fetch every delivered image up front.
  useEffect(() => {
    if (
      !image ||
      !access ||
      !nearViewport ||
      sizeState !== "ready" ||
      !saveAvailable ||
      (sizeBytes === null && !legacyUnmeasuredImage) ||
      (sizeBytes !== null &&
        sizeBytes > (workspaceFile ? 32 : 50) * 1024 * 1024)
    ) {
      return;
    }
    const abort = new AbortController();
    let url: string | null = null;
    const source = (
      workspaceFile
        ? (access.downloadWorkspaceFile ?? access.download)
        : access.download
    )(reference, abort.signal);
    source.then(
      (blob) => {
        if (abort.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setPreview(url);
      },
      (reason: unknown) => {
        if (!abort.signal.aborted) setError(errorMessage(reason));
      },
    );
    setThumbnailBroken(false);
    return () => {
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [
    access,
    image,
    reference,
    sizeState,
    sizeBytes,
    saveAvailable,
    workspaceFile,
    nearViewport,
  ]);

  const download = async () => {
    // T-0822: the button stays enabled while busy so a keyboard-initiated
    // download does not drop focus to <body>; re-entry is guarded here.
    if (!access || busy) return;
    setBusy(true);
    setError(null);
    try {
      const value = workspaceFile
        ? access.saveWorkspaceFile
          ? await access.saveWorkspaceFile(reference, sizeBytes ?? undefined)
          : await (access.downloadWorkspaceFile ?? access.download)(reference)
        : await (access.downloadForSave ?? access.download)(reference);
      downloadBlob(value, name);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  if (workspaceFile && access?.workspacePathAvailable?.(reference) === false) {
    return null;
  }

  const previewDisabled =
    !access ||
    !saveAvailable ||
    (workspaceFile
      ? access.previewAvailable === false
      : access.deliveredPreviewAvailable === false);

  return (
    <li
      ref={itemRef}
      className={`${styles.attachment} ${previewOpen ? styles.expanded : ""}`}
      data-attachment={name}
    >
      {preview && !previewOpen && !thumbnailBroken ? (
        <button
          type="button"
          className={styles.previewButton}
          aria-haspopup="dialog"
          aria-label={t("View {name} full screen", { name })}
          onClick={() => setLightboxOpen(true)}
        >
          <img
            className={styles.preview}
            src={preview}
            alt={name}
            width={1200}
            height={900}
            decoding="async"
            // A damaged image would otherwise hold a blank 4:3 box over the row.
            onError={() => setThumbnailBroken(true)}
          />
        </button>
      ) : null}
      <div className={styles.row}>
        <button
          type="button"
          className={styles.nameButton}
          disabled={previewDisabled}
          title={reference}
          onClick={() => setPreviewOpen((value) => !value)}
        >
          <FileIcon className={styles.fileIcon} />
          <span className={styles.name} translate="no">
            <span className={styles.nameStem}>{nameParts.stem}</span>
            {nameParts.extension ? (
              <span className={styles.nameExtension}>
                {nameParts.extension}
              </span>
            ) : null}
          </span>
        </button>
        {size ? (
          <span
            className={styles.fileSize}
            title={
              sizeBytes === null ? undefined : `${sizeBytes.toLocaleString()} B`
            }
          >
            {size}
          </span>
        ) : largerThanBytes !== null ? (
          <span className={styles.fileSize}>
            {t("Over {size}", { size: formatAttachmentSize(largerThanBytes) })}
          </span>
        ) : null}
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.download}
            disabled={previewDisabled}
            aria-expanded={previewOpen}
            aria-controls={previewId}
            aria-label={t(
              previewOpen ? "Hide preview for {name}" : "Preview {name}",
              {
                name,
              },
            )}
            data-attachment-preview
            onClick={() => setPreviewOpen((value) => !value)}
          >
            {previewOpen ? t("Hide preview") : t("Preview")}
          </button>
          <button
            type="button"
            className={styles.download}
            disabled={
              !access ||
              !saveAvailable ||
              (!workspaceFile && access.deliveredPreviewAvailable === false)
            }
            aria-label={t("Download {name}", { name })}
            onClick={() => void download()}
          >
            {busy ? t("Downloading…") : t("Download")}
          </button>
        </div>
        {onCompareVersions ? (
          <button
            type="button"
            aria-label={t("Compare versions of {name}", { name })}
            onClick={onCompareVersions}
          >
            {t("Compare versions")}
          </button>
        ) : null}
      </div>
      {previewOpen &&
      access &&
      saveAvailable &&
      (workspaceFile
        ? access.previewAvailable !== false
        : access.deliveredPreviewAvailable !== false) ? (
        <div id={previewId} className={styles.previewPanel}>
          <ArtifactPreview
            name={name}
            embedded
            path={reference}
            workspaceFile={workspaceFile}
            sizeRequired={!workspaceFile && !image}
            sizePending={sizeState === "pending"}
            downloadAvailable={saveAvailable}
            {...(sizeBytes === null ? {} : { sizeBytes })}
            {...(largerThanBytes === null ? {} : { largerThanBytes })}
            loadBlob={(signal) =>
              (workspaceFile
                ? (access.downloadWorkspaceFile ?? access.download)
                : access.download)(reference, signal)
            }
            {...(workspaceFile
              ? {
                  downloadBlob: (signal: AbortSignal | undefined) =>
                    access.saveWorkspaceFile
                      ? access.saveWorkspaceFile(
                          reference,
                          sizeBytes ?? undefined,
                          signal,
                        )
                      : (access.downloadWorkspaceFile ?? access.download)(
                          reference,
                          signal,
                        ),
                }
              : access.downloadForSave
                ? {
                    downloadBlob: (signal: AbortSignal | undefined) =>
                      access.downloadForSave!(reference, signal),
                  }
                : {})}
          />
        </div>
      ) : null}
      {error ? (
        <p className={styles.error} role="status" title={error}>
          {t("This file could not be loaded.")}
        </p>
      ) : null}
      {thumbnailBroken && !previewOpen ? (
        <p className={styles.error} role="status">
          {t(BROKEN_IMAGE)}
        </p>
      ) : null}
      {!saveAvailable ? (
        <p className={styles.error} role="status">
          {t("No preview or download route is available for this file.")}
        </p>
      ) : null}
      {lightboxOpen ? (
        <Suspense fallback={null}>
          <ImageLightbox
            src={thumbnailBroken ? null : preview}
            name={name}
            canDownload={Boolean(
              access &&
              saveAvailable &&
              (workspaceFile || access.deliveredPreviewAvailable !== false),
            )}
            downloading={busy}
            downloadError={error}
            onDownload={() => void download()}
            onClose={() => setLightboxOpen(false)}
          />
        </Suspense>
      ) : null}
    </li>
  );
}
