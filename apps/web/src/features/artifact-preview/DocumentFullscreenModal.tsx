import { useId, useRef, useState, type ReactNode } from "react";
import { CloseIcon, CopyIcon, DownloadIcon } from "../../ui/Icon.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./DocumentFullscreenModal.module.css";

export type FullscreenDocumentKind =
  "markdown" | "pdf" | "html" | "xlsx" | "docx";

export interface DocumentFullscreenModalProps {
  /** Display name / title shown in the top bar. */
  name: string;
  /** Short format tag such as MD, PDF, or HTML. */
  badge?: string | undefined;
  /** Optional workspace path shown when distinct from the display name. */
  path?: string | undefined;
  /** Controls viewport stage layout and Markdown width toggle. */
  kind: FullscreenDocumentKind;
  copyState?: "copied" | "failed" | null | undefined;
  onCopyPath?: (() => void) | undefined;
  canDownload?: boolean | undefined;
  downloading?: boolean | undefined;
  onDownload?: (() => void) | undefined;
  onClose: () => void;
  children: ReactNode;
}

export function DocumentFullscreenModal({
  name,
  badge,
  path,
  kind,
  copyState = null,
  onCopyPath,
  canDownload = false,
  downloading = false,
  onDownload,
  onClose,
  children,
}: DocumentFullscreenModalProps) {
  const t = useUiText();
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [fullWidth, setFullWidth] = useState(false);

  const distinctPath = path && path !== name ? path : null;
  const stageClassName =
    kind === "markdown"
      ? `${styles.stage} ${styles.markdownStage}`
      : `${styles.stage} ${styles.fillStage}`;

  return (
    <ModalSurface
      backdropClassName={styles.backdrop ?? ""}
      dialogClassName={styles.dialog ?? ""}
      labelledBy={titleId}
      initialFocusRef={closeButtonRef}
      onEscape={onClose}
    >
      <header className={styles.header} data-document-fullscreen={kind}>
        <div className={styles.identity}>
          <div className={styles.titleRow}>
            <h2
              id={titleId}
              className={styles.title}
              translate="no"
              title={name}
            >
              {name}
            </h2>
            {badge ? <span className={styles.badge}>{badge}</span> : null}
          </div>
          {distinctPath ? (
            <p className={styles.path} translate="no" title={distinctPath}>
              {distinctPath}
            </p>
          ) : null}
        </div>
        <div className={styles.actions}>
          {kind === "markdown" ? (
            <button
              type="button"
              className={styles.button}
              aria-pressed={fullWidth}
              data-document-width-toggle=""
              onClick={() => setFullWidth((value) => !value)}
            >
              {fullWidth ? t("Reading width") : t("Full width")}
            </button>
          ) : null}
          {path && onCopyPath ? (
            <button
              type="button"
              className={styles.button}
              onClick={onCopyPath}
            >
              <CopyIcon size={14} />
              {copyState === "copied" ? t("Path copied") : t("Copy path")}
            </button>
          ) : null}
          {onDownload ? (
            <button
              type="button"
              className={styles.button}
              disabled={!canDownload}
              aria-label={t("Download {name}", { name })}
              onClick={onDownload}
            >
              <DownloadIcon size={14} />
              {downloading ? t("Downloading…") : t("Download")}
            </button>
          ) : null}
          <button
            ref={closeButtonRef}
            type="button"
            className={`${styles.button} ${styles.closeButton}`}
            aria-label={t("Exit full screen")}
            data-document-fullscreen-close=""
            onClick={onClose}
          >
            <CloseIcon size={14} />
            <span>{t("Exit full screen")}</span>
          </button>
        </div>
      </header>
      <div className={stageClassName} data-document-fullscreen-stage={kind}>
        {kind === "markdown" ? (
          <div
            className={
              fullWidth
                ? `${styles.markdownSheet} ${styles.markdownSheetWide}`
                : styles.markdownSheet
            }
          >
            {children}
          </div>
        ) : (
          children
        )}
      </div>
    </ModalSurface>
  );
}
