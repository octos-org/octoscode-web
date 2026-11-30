import { lazy, Suspense, useContext, useEffect, useState } from "react";
import { errorMessage } from "../../shared/errors.ts";
import { artifactKind } from "../artifact-preview/artifact-kind.ts";
import {
  honestImageLabel,
  sanitizedSvgBlob,
} from "../artifact-preview/image-lightbox-view.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import { AttachmentAccessContext } from "../timeline/attachment-access.ts";
import { attachmentName, isPreviewableImage } from "../timeline/attachments.ts";

const ImageLightbox = lazy(() =>
  import("../artifact-preview/ImageLightbox.tsx").then((module) => ({
    default: module.ImageLightbox,
  })),
);

const MAX_WORKSPACE_IMAGE_BYTES = 32 * 1024 * 1024;
const MAX_WORKSPACE_SVG_BYTES = 10 * 1024 * 1024;

export function workspaceImagePath(rawSrc: string | undefined): string | null {
  if (!rawSrc || rawSrc.startsWith("#") || rawSrc.startsWith("?")) return null;
  try {
    let path = rawSrc.split(/[?#]/, 1)[0]!;
    const drivePath = /^[a-z]:[\\/]/i.test(path);
    if (
      !drivePath &&
      (/^[a-z][\w+.-]*:/i.test(rawSrc) || rawSrc.startsWith("//"))
    ) {
      const url = new URL(rawSrc.startsWith("//") ? "https:" + rawSrc : rawSrc);
      if (url.protocol !== "file:" || url.hostname) return null;
      path = url.pathname.replace(/^\/([a-z]:\/)/i, "$1");
    }
    path = decodeURIComponent(path).replace(/^(\.\/)+/, "");
    if (
      !path ||
      path.endsWith("/") ||
      /\p{Cc}/u.test(path) ||
      /^[\\/]{2}/.test(path)
    ) {
      return null;
    }
    if (!isPreviewableImage(path) && artifactKind(path) !== "svg") return null;
    return path;
  } catch {
    return null;
  }
}

export function MarkdownImage({
  src,
  alt,
}: {
  src?: string | undefined;
  alt?: string | undefined;
}) {
  const t = useUiText();
  const access = useContext(AttachmentAccessContext);
  const path = workspaceImagePath(src);
  if (
    !path ||
    !access?.previewAvailable ||
    !access.workspacePathAvailable?.(path)
  ) {
    return <span className="md-image-alt">{alt ?? t("Image")}</span>;
  }
  return <WorkspaceMarkdownImage path={path} alt={alt} />;
}

function WorkspaceMarkdownImage({
  path,
  alt,
}: {
  path: string;
  alt?: string | undefined;
}) {
  const t = useUiText();
  const access = useContext(AttachmentAccessContext)!;
  const name = attachmentName(path);
  const label = honestImageLabel(alt, name);
  const isSvg = artifactKind(path) === "svg";
  const maxBytes = isSvg ? MAX_WORKSPACE_SVG_BYTES : MAX_WORKSPACE_IMAGE_BYTES;

  const [url, setUrl] = useState<string | null>(null);
  const [sizeBytes, setSizeBytes] = useState<number | undefined>(undefined);
  const [saveAvailable, setSaveAvailable] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    let objectUrl: string | null = null;
    setUrl(null);
    setFailed(null);
    setSaveAvailable(true);
    setSizeBytes(undefined);

    const load = async () => {
      if (access.describe) {
        const info = await access.describe(path, true);
        if (abort.signal.aborted) return;
        if (info?.saveAvailable === false) {
          setSaveAvailable(false);
          setFailed(
            t("No preview or download route is available for this file."),
          );
          return;
        }
        if (info?.sizeBytes !== undefined) setSizeBytes(info.sizeBytes);
        if (
          (info?.sizeBytes !== undefined && info.sizeBytes > maxBytes) ||
          (info?.sizeBytes === undefined && info?.largerThanBytes !== undefined)
        ) {
          setFailed(
            t(
              "This file is too large for safe inline preview. Download it to open it in another app.",
            ),
          );
          return;
        }
      }
      const reader = access.downloadWorkspaceFile ?? access.download;
      const blob = await reader(path, abort.signal);
      if (abort.signal.aborted) return;
      if (blob.size > maxBytes) {
        setFailed(
          t(
            "This file is too large for safe inline preview. Download it to open it in another app.",
          ),
        );
        return;
      }
      if (isSvg) {
        const svgBlob = sanitizedSvgBlob(await blob.text());
        if (abort.signal.aborted) return;
        if (!svgBlob) {
          setFailed(
            t(
              "This image can't be shown. The file may be damaged; download it to check.",
            ),
          );
          return;
        }
        objectUrl = URL.createObjectURL(svgBlob);
      } else {
        objectUrl = URL.createObjectURL(blob);
      }
      setUrl(objectUrl);
    };

    void load().catch((reason: unknown) => {
      if (!abort.signal.aborted) setFailed(errorMessage(reason));
    });

    return () => {
      abort.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [access, isSvg, maxBytes, path, t]);

  const download = async () => {
    if (downloading || !saveAvailable) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      const value = access.saveWorkspaceFile
        ? await access.saveWorkspaceFile(path, sizeBytes)
        : await (access.downloadWorkspaceFile ?? access.download)(path);
      const href = URL.createObjectURL(value);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = name;
      anchor.rel = "noopener";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 0);
    } catch (reason) {
      setDownloadError(errorMessage(reason));
    } finally {
      setDownloading(false);
    }
  };

  if (failed) {
    return (
      <span className="md-image-error" role="status" title={failed}>
        {t("Could not load image {label}.", { label })}
      </span>
    );
  }
  if (!url) {
    return (
      <span className="md-image-alt" role="status">
        {label}
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        className="md-image-button"
        aria-haspopup="dialog"
        aria-label={t("View {name} full screen", { name: label })}
        onClick={() => setLightboxOpen(true)}
      >
        <img
          src={url}
          alt={label}
          loading="lazy"
          decoding="async"
          onError={() =>
            setFailed(
              t(
                "This image can't be shown. The file may be damaged; download it to check.",
              ),
            )
          }
        />
      </button>
      {lightboxOpen ? (
        <Suspense fallback={null}>
          <ImageLightbox
            src={url}
            name={name}
            alt={alt}
            svgSurface={isSvg}
            canDownload={saveAvailable}
            downloading={downloading}
            downloadError={downloadError}
            onDownload={() => void download()}
            onClose={() => setLightboxOpen(false)}
          />
        </Suspense>
      ) : null}
    </>
  );
}
