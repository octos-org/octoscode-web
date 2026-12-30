import type { DeliveredTextCommands } from "@octos-org/octospace-client/protocol";
import { lazy, Suspense, useState } from "react";
import type { WorkspaceTreeEntry } from "@octos-org/octospace-client/session-files";
import { ArrowLeftIcon, FileIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import { attachmentName, isWorkspaceUpload } from "../timeline/attachments.ts";
import { outputFileKey } from "../timeline/session-file-read.ts";
import {
  filterVisibleAttachments,
  isDeliverableArtifactPath,
  isInternalScratchPath,
} from "../timeline/artifact-tools.ts";
import { SentFilePreview } from "./SentFilePreview.tsx";
import type { SessionFileChange } from "./session-changes.ts";
import type { resolvePanelFile } from "./panel-selection.ts";
import styles from "./SessionPanelTabs.module.css";

const DeliveredTextEditor = lazy(() =>
  import("../artifact-preview/DeliveredTextEditor.tsx").then((module) => ({
    default: module.DeliveredTextEditor,
  })),
);

export interface OutputsTabProps {
  /** Files this Session's tools created or wrote. */
  changes: readonly SessionFileChange[];
  /** Files Octos sent with its replies: server paths or upload handles. */
  delivered: readonly string[];
  /** Lets a sent file be matched with the same file written here. */
  workspaceRoot?: string | undefined;
  /** Null when this server cannot serve Session files. */
  access: AttachmentAccess | null;
  editCommands?: DeliveredTextCommands | null;
  mayEdit?: boolean;
  editBusy?: boolean;
  editScope?: string;
  selectedPath: string | null;
  selected: ReturnType<typeof resolvePanelFile>;
  /** The server listed this workspace's tree (T-0417) — plain files preview. */
  workspaceListed?: boolean | undefined;
  folderEntries?: readonly WorkspaceTreeEntry[] | null | undefined;
  onSelectPath: (path: string | null) => void;
  onOpenDelivered: (reference: string) => void;
  onSaveOutputToNote?:
    | ((title: string, markdown: string) => void | Promise<void>)
    | undefined;
  /** Chat's file-outputs permission entry (T-E); absent in Code. */
  headerNote?: React.ReactNode | undefined;
  onCompose: (() => void) | null;
  /** A chat's folder is "this folder", never a workspace. */
  chat?: boolean | undefined;
}

/**
 * What this Session produced: files written in the folder, files sent to you,
 * and background work's outputs. Gathered from tool events, so a file shows
 * here whether or not the model chose to send it.
 */
export function OutputsTab(props: OutputsTabProps) {
  const t = useUiText();
  const [revision, setRevision] = useState(0);
  const [savingNote, setSavingNote] = useState(false);

  const root = props.workspaceRoot ?? "";
  const written = props.changes.filter(
    (change) =>
      change.operation !== "delete" &&
      isDeliverableArtifactPath(change.path, root),
  );
  const delivered = filterVisibleAttachments(
    props.delivered.filter(
      (reference) => !isInternalScratchPath(reference, root),
    ),
  );
  const writtenHere = new Set(
    written.map((change) => outputFileKey(change.path, root)),
  );
  // Plain files the user already had in the folder: not this Session's
  // writes or sends (one listing each), never directories or dot-internals.
  const folderInputs = (props.folderEntries ?? []).filter(
    (entry) =>
      entry.kind === "file" &&
      !entry.name.startsWith(".") &&
      !writtenHere.has(outputFileKey(entry.path, root)) &&
      !delivered.some(
        (reference) =>
          outputFileKey(reference, root) === outputFileKey(entry.path, root),
      ),
  );

  if (props.selectedPath) {
    const { change, reference, found } = props.selected;
    const access = props.access;
    const deleted = change?.operation === "delete";
    const workspaceRead =
      change &&
      access?.downloadWorkspaceFile &&
      access.workspacePathAvailable?.(change.path)
        ? access.downloadWorkspaceFile
        : null;
    // The same preview as the transcript: a written file through the
    // workspace reader, a sent one through the delivered-file route. A file
    // picked in the workspace tree (T-0417) is no change of this Session but
    // reads through the same workspace route.
    const treeRead =
      props.workspaceListed &&
      !found &&
      access?.downloadWorkspaceFile &&
      access.workspacePathAvailable?.(props.selectedPath)
        ? access.downloadWorkspaceFile
        : null;
    const preview = deleted
      ? null
      : workspaceRead
        ? { reference: change!.path, workspaceFile: true }
        : treeRead
          ? { reference: props.selectedPath, workspaceFile: true }
          : reference && access && access.deliveredPreviewAvailable !== false
            ? { reference, workspaceFile: isWorkspaceUpload(reference) }
            : null;
    const previewKey = JSON.stringify([
      preview?.reference,
      change?.previewId,
      revision,
    ]);
    const ordinaryPreview =
      preview && access ? (
        <SentFilePreview
          key={previewKey}
          reference={preview.reference}
          workspaceFile={preview.workspaceFile}
          access={access}
        />
      ) : found ? (
        <p className={styles.empty}>
          {t(
            deleted
              ? "This file was deleted. You can still review its retained diff."
              : "This server cannot preview this file. You can review its retained diff if available.",
          )}
        </p>
      ) : null;
    return (
      <div className={styles.previewPane}>
        <div className={styles.selectionActions}>
          <button
            type="button"
            className={styles.back}
            onClick={() => props.onSelectPath(null)}
          >
            <ArrowLeftIcon />
            {t("All outputs")}
          </button>
          {preview ? (
            <button
              type="button"
              className={styles.action}
              onClick={() => setRevision((value) => value + 1)}
            >
              {t("Refresh")}
            </button>
          ) : null}
          {preview &&
          access &&
          props.onSaveOutputToNote &&
          /\.(md|markdown|txt|csv|json|html?)$/i.test(
            attachmentName(preview.reference),
          ) ? (
            <button
              type="button"
              className={styles.action}
              data-output-save-to-note="entry"
              disabled={savingNote}
              onClick={() => {
                setSavingNote(true);
                const readBlob =
                  preview.workspaceFile && access.downloadWorkspaceFile
                    ? access.downloadWorkspaceFile(preview.reference)
                    : access.download(preview.reference);
                void readBlob
                  .then((blob) => blob.text())
                  .then((text) => {
                    if (!text.trim()) return;
                    const name = attachmentName(preview.reference).replace(
                      /\.[^.]+$/,
                      "",
                    );
                    return props.onSaveOutputToNote?.(name, text);
                  })
                  .finally(() => setSavingNote(false));
              }}
            >
              {savingNote ? t("Saving…") : t("Save to notes")}
            </button>
          ) : null}
        </div>
        {workspaceRead && !deleted ? (
          <p className={styles.note}>
            {t(
              props.chat
                ? "Current version in this folder"
                : "Current workspace file",
            )}
          </p>
        ) : null}
        {!deleted &&
        reference &&
        props.editCommands &&
        (/\.(md|markdown|csv)$/i.test(attachmentName(reference)) ||
          (props.editCommands.supportsHtml &&
            /\.html?$/i.test(attachmentName(reference)))) ? (
          <Suspense fallback={ordinaryPreview}>
            <DeliveredTextEditor
              key={JSON.stringify([
                props.editScope,
                props.editCommands.sessionId,
                reference,
              ])}
              refreshVersion={revision}
              commands={props.editCommands}
              writable={Boolean(props.mayEdit)}
              modelBusy={Boolean(props.editBusy)}
              reference={reference}
            >
              {ordinaryPreview}
            </DeliveredTextEditor>
          </Suspense>
        ) : (
          ordinaryPreview
        )}
      </div>
    );
  }

  if (!written.length && !delivered.length && !folderInputs.length) {
    return (
      <div className={styles.stack}>
        {props.headerNote}
        <div className={styles.empty}>
          <p>
            {t(
              "Nothing yet. Files Octos writes or sends in this session show here.",
            )}
          </p>
          {props.onCompose ? (
            <button type="button" onClick={props.onCompose}>
              {t("Write a request")}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.stack}>
      {props.headerNote}
      {written.length ? (
        <section className={styles.section} aria-labelledby="outputs-written">
          <div className={styles.sectionTitle}>
            <h3 id="outputs-written">{t("Written in this folder")}</h3>
            <span>{written.length}</span>
          </div>
          <ul className={styles.rows}>
            {written.map((change) => (
              <li key={change.path}>
                <button
                  type="button"
                  className={styles.row}
                  title={change.path}
                  onClick={() => props.onSelectPath(change.path)}
                >
                  <FileIcon />
                  <span className={styles.rowText}>
                    <strong>{attachmentName(change.path)}</strong>
                    <small>
                      {[
                        folderOf(change.path),
                        change.bytesWritten === null
                          ? null
                          : formatBytes(change.bytesWritten),
                      ]
                        .filter(Boolean)
                        .join(" · ") ||
                        t(change.operation === "create" ? "New" : "Written")}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {delivered.length ? (
        <section className={styles.section} aria-labelledby="outputs-delivered">
          <div className={styles.sectionTitle}>
            <h3 id="outputs-delivered">{t("Sent to you")}</h3>
            <span>{delivered.length}</span>
          </div>
          <ul className={styles.rows}>
            {delivered.map((reference) => (
              <li key={reference}>
                <button
                  type="button"
                  className={styles.row}
                  disabled={!props.access}
                  title={reference}
                  onClick={() => props.onOpenDelivered(reference)}
                >
                  <FileIcon />
                  <span className={styles.rowText}>
                    <strong>{attachmentName(reference)}</strong>
                    <small>
                      {writtenHere.has(outputFileKey(reference, root))
                        ? t("Also written in this folder")
                        : folderOf(reference)}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {folderInputs.length ? (
        <section className={styles.section} aria-labelledby="outputs-folder">
          <div className={styles.sectionTitle}>
            <h3 id="outputs-folder">{t("Already in this folder")}</h3>
            <span>{folderInputs.length}</span>
          </div>
          <ul className={styles.rows}>
            {folderInputs.map((entry) => (
              <li key={entry.path}>
                <button
                  type="button"
                  className={styles.row}
                  title={entry.path}
                  onClick={() => props.onSelectPath(entry.path)}
                >
                  <FileIcon />
                  <span className={styles.rowText}>
                    <strong>{entry.name}</strong>
                    <small>{t("Not written by Octos")}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function folderOf(path: string) {
  const slash = path.lastIndexOf("/");
  return slash > 0 ? path.slice(0, slash) : "";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
