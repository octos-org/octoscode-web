import { useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { CloseIcon } from "../../ui/ShellIcons.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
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

export function SpacePreview({
  file,
  client,
  capabilities,
  onClose,
  onOpenSourceSession,
  sessionTitle,
}: SpaceFileProps & {
  onClose: () => void;
  onOpenSourceSession: (file: RecentOutputRecord) => Promise<boolean>;
  sessionTitle?: string | null | undefined;
}) {
  const t = useUiText();
  const heading = useId();
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const { access, workspaceFile } = useSpaceAccess({
    client,
    capabilities,
    file,
  });
  const openSession = async () => {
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
            {file.workspaceLabel} / {file.path}
          </p>
        </div>
        <button
          type="button"
          className={styles.jump}
          disabled={opening}
          title={sessionTitle || file.workspaceLabel}
          onClick={() => void openSession()}
        >
          {opening
            ? t("Opening…")
            : file.origin === "delivery"
              ? t("Open source session")
              : t("Open workspace")}
        </button>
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
        {access ? (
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
