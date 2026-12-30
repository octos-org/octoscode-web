import { useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octospace-client/protocol";
import { CloseIcon } from "../../ui/ShellIcons.tsx";
import { DownloadIcon } from "../../ui/Icon.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { usePreferences } from "../preferences/preferences.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { SentFilePreview } from "../side-panel/SentFilePreview.tsx";
import { isWorkspaceUpload } from "../timeline/attachments.ts";
import { createSessionAttachmentAccess } from "../timeline/session-attachment-access.ts";
import type { RecentOutputRecord } from "./recent-outputs-model.ts";
import { spaceTitle, type SpaceFile } from "./space-model.ts";
import styles from "./RecentOutputsPage.module.css";

interface SpaceFileProps {
  file: SpaceFile;
  client: OctosUiClient;
  capabilities: UiProtocolCapabilities;
}

function useSpaceAccess({ client, capabilities, file }: SpaceFileProps) {
  const access = useMemo(
    () =>
      createSessionAttachmentAccess({
        client,
        capabilities,
        sessionId: file.sessionId,
        profileId: file.profileId,
        workspaceRoot: file.workspaceRoot,
        getSizeMetadata: (reference) =>
          reference === file.reference ? file.sizeBytes : undefined,
      }),
    [client, capabilities, file],
  );
  return {
    access,
    workspaceFile:
      file.origin === "workspace" || isWorkspaceUpload(file.reference),
  };
}

export function SpaceThumbnail(props: SpaceFileProps) {
  const { access, workspaceFile } = useSpaceAccess(props);
  const { reference } = props.file;
  const target = useRef<HTMLSpanElement>(null);
  const [inView, setInView] = useState(false);
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry?.isIntersecting)),
      { rootMargin: "160px" },
    );
    observer.observe(target.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!inView || !access) return;
    const read = workspaceFile
      ? access.previewAvailable && access.downloadWorkspaceFile
      : access.deliveredPreviewAvailable && access.download;
    if (!read) return;
    const controller = new AbortController();
    let preview: string | undefined;
    void read(reference, controller.signal).then(
      (image) => {
        if (controller.signal.aborted) return;
        preview = URL.createObjectURL(image);
        setUrl(preview);
      },
      () => {
        if (!controller.signal.aborted) setUrl(undefined);
      },
    );
    return () => {
      controller.abort();
      if (preview) URL.revokeObjectURL(preview);
      setUrl(undefined);
    };
  }, [access, reference, inView, workspaceFile]);

  return (
    <span className={styles.thumbnail} ref={target}>
      {url && (
        <img
          alt=""
          src={url}
          decoding="async"
          onError={() => setUrl(undefined)}
        />
      )}
    </span>
  );
}

function formatMediaDuration(sec: number | undefined): string {
  if (sec === undefined || !Number.isFinite(sec) || sec <= 0) return "";
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const total = Math.round(sec);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function MediaLibraryPreview({
  file,
  client,
}: {
  file: SpaceFile;
  client: OctosUiClient;
}) {
  const { language } = usePreferences();
  const zh = language === "zh";
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handle = file.mediaHandle;
    if (!handle) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    let objectUrl: string | null = null;
    setLoading(true);
    setError(null);
    void client
      .mediaProxyCommands()
      .then((api) => api.fetchMediaBlob(handle, controller.signal))
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : zh
              ? "加载媒体文件失败"
              : "Failed to load media file",
        );
        setLoading(false);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setUrl(null);
    };
  }, [client, file.mediaHandle, zh]);

  const dur = formatMediaDuration(file.durationSec);
  const ext = file.name.split(".").at(-1)?.toUpperCase() || "FILE";

  return (
    <div className={styles.mediaPreview} data-library-media-preview={file.origin}>
      {loading ? (
        <p className={styles.mediaStatus} role="status">
          {zh ? "正在加载音视频…" : "Loading media…"}
        </p>
      ) : error ? (
        <p className={styles.mediaStatus} role="alert">
          {error}
        </p>
      ) : url ? (
        file.kind === "video" ? (
          <video
            className={styles.mediaVideo}
            src={url}
            controls
            playsInline
            loop
          />
        ) : (
          <div className={styles.mediaAudioCard}>
            <audio className={styles.mediaAudio} src={url} controls />
          </div>
        )
      ) : null}

      <div className={styles.mediaMetaBar}>
        <div className={styles.mediaMetaText}>
          {file.mediaSummary ? (
            <p className={styles.mediaSummary}>{file.mediaSummary}</p>
          ) : null}
          {dur ? (
            <span className={styles.mediaMetaPill}>{dur}</span>
          ) : null}
        </div>
        {url ? (
          <a
            className={styles.mediaDownloadLink}
            href={url}
            download={file.name}
          >
            <DownloadIcon size={14} />
            <span>{ext}</span>
          </a>
        ) : null}
      </div>
    </div>
  );
}

export function SpacePreview({
  file,
  client,
  capabilities,
  onClose,
  onOpenSourceSession,
  onOpenMediaStudio,
  sessionTitle,
}: SpaceFileProps & {
  onClose: () => void;
  onOpenSourceSession: (file: RecentOutputRecord) => Promise<boolean>;
  onOpenMediaStudio?: ((kind: "podcast" | "video") => void) | undefined;
  sessionTitle?: string | null | undefined;
}) {
  const t = useUiText();
  const { language } = usePreferences();
  const zh = language === "zh";
  const heading = useId();
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const isStudioMedia = file.origin === "podcast" || file.origin === "video";
  const { access, workspaceFile } = useSpaceAccess({
    client,
    capabilities,
    file,
  });
  const openSession = async () => {
    if (isStudioMedia && onOpenMediaStudio) {
      onClose();
      onOpenMediaStudio(file.origin as "podcast" | "video");
      return;
    }
    setOpening(true);
    setFailed(false);
    try {
      if (!(await onOpenSourceSession(file))) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setOpening(false);
    }
  };
  const studioLabel =
    file.origin === "podcast"
      ? zh
        ? "播客工作室"
        : t("Podcast Studio")
      : file.origin === "video"
        ? zh
          ? "视频工作室"
          : t("Video Studio")
        : file.workspaceLabel;
  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.viewer!}
      labelledBy={heading}
      closeOnBackdrop
      onEscape={onClose}
    >
      <header className={styles.previewTitle}>
        <div>
          <h2 id={heading} title={file.name}>
            {spaceTitle(file)}
          </h2>
          <p title={file.path}>
            {studioLabel} / {file.path}
          </p>
        </div>
        {!isStudioMedia || onOpenMediaStudio ? (
          <button
            type="button"
            className={styles.jump}
            disabled={opening}
            title={sessionTitle || studioLabel}
            onClick={() => void openSession()}
          >
            {opening
              ? t("Opening…")
              : file.origin === "podcast"
                ? zh
                  ? "打开播客工作室"
                  : t("Podcast Studio")
                : file.origin === "video"
                  ? zh
                    ? "打开视频工作室"
                    : t("Video Studio")
                  : file.origin === "delivery"
                    ? t("Open source session")
                    : t("Open workspace")}
          </button>
        ) : null}
        <button
          type="button"
          className={styles.icon}
          aria-label={t("Close")}
          onClick={onClose}
        >
          <CloseIcon size={17} />
        </button>
      </header>
      {failed && (
        <p role="status">
          {t(
            "Could not open this session. It may have been deleted or become unavailable.",
          )}
        </p>
      )}
      <div className={styles.previewBody}>
        {file.mediaHandle ? (
          <MediaLibraryPreview file={file} client={client} />
        ) : access ? (
          <SentFilePreview
            reference={file.reference}
            workspaceFile={workspaceFile}
            access={access}
          />
        ) : (
          <p role="status">
            {t("No preview or download route is available for this file.")}
          </p>
        )}
      </div>
    </ModalSurface>
  );
}
