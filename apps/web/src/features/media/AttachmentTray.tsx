import { useState, useSyncExternalStore } from "react";
import type { ModelFacts } from "../composer-bar/model-facts.ts";
import { FileIcon } from "../../ui/Icon.tsx";
import { CloseIcon } from "../../ui/ShellIcons.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  attachmentNameParts,
  formatAttachmentSize,
} from "../timeline/attachments.ts";
import type {
  AttachmentDraft,
  AttachmentDraftStore,
} from "./attachment-drafts.ts";
import styles from "./AttachmentTray.module.css";

/** What this Session's next message carries, inside the composer. */
export function AttachmentTray({
  store,
  modelFacts,
  onRetry,
  onRemoved,
}: {
  store: AttachmentDraftStore;
  modelFacts: ModelFacts;
  onRetry: (id: string) => void;
  onRemoved: () => void;
}) {
  const t = useUiText();
  const { entries } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  if (!entries.length) return null;
  const ready = entries.filter((entry) => entry.status === "ready").length;
  return (
    <>
      {entries.length > 1 && ready < entries.length ? (
        <div className={styles.batch} role="status">
          <progress
            value={ready}
            max={entries.length}
            aria-label={t("Files uploaded")}
          />
          {t("{ready} of {total} files uploaded", {
            ready,
            total: entries.length,
          })}
        </div>
      ) : null}
      <ul className={styles.tray} aria-label={t("Attached files")}>
        {entries.map((entry) => (
          <TrayItem
            key={entry.id}
            entry={entry}
            onRetry={() => onRetry(entry.id)}
            onRemove={() => {
              store.remove(entry.id);
              onRemoved();
            }}
          />
        ))}
      </ul>
      {entries.some((entry) => entry.mime.startsWith("image/")) ? (
        <p className="field-note" role="status">
          {modelFacts.imagesStripped
            ? t("This configuration does not send images to the model.")
            : modelFacts.vision === false
              ? t(
                  "This model cannot read the attached image. Choose a model with image support.",
                )
              : modelFacts.vision === true
                ? t("This model accepts image attachments.")
                : t("Image support is unknown for this model.")}
        </p>
      ) : null}
    </>
  );
}

function TrayItem({
  entry,
  onRetry,
  onRemove,
}: {
  entry: AttachmentDraft;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const t = useUiText();
  const [previewFailed, setPreviewFailed] = useState(false);
  const { stem, extension } = attachmentNameParts(entry.name);
  const stalled = entry.status === "selected" || entry.status === "error";
  return (
    <li className={styles.item} data-status={entry.status} title={entry.name}>
      {entry.previewUrl && !previewFailed ? (
        <img
          className={styles.thumbnail}
          src={entry.previewUrl}
          alt=""
          onError={() => setPreviewFailed(true)}
        />
      ) : (
        <FileIcon className={styles.icon} />
      )}
      <span className={styles.name} translate="no">
        <span className={styles.stem}>{stem}</span>
        {extension ? <span>{extension}</span> : null}
      </span>
      <span className={styles.status} role="status">
        {entry.status === "uploading" ? (
          <>
            <progress
              className={styles.activity}
              aria-label={t("Uploading {name}", { name: entry.name })}
            />
            {t("Uploading {size}…", {
              size: formatAttachmentSize(entry.bytes),
            })}
          </>
        ) : entry.status === "error" ? (
          t("Upload failed")
        ) : entry.status === "selected" ? (
          t("Not uploaded")
        ) : (
          formatAttachmentSize(entry.bytes)
        )}
      </span>
      {stalled ? (
        <button
          type="button"
          className={styles.retry}
          aria-label={t("Retry uploading {name}", { name: entry.name })}
          onClick={onRetry}
        >
          {t("Retry")}
        </button>
      ) : null}
      <button
        type="button"
        className={styles.remove}
        aria-label={t("Remove {name}", { name: entry.name })}
        title={t("Remove {name}", { name: entry.name })}
        onClick={onRemove}
      >
        <CloseIcon />
      </button>
    </li>
  );
}
