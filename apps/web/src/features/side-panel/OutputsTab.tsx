import type { DeliveredTextCommands } from "@octos-org/octoscode-client/protocol";
import { lazy, Suspense, useState } from "react";
import type { WorkspaceTreeEntry } from "@octos-org/octoscode-client/session-files";
import { ArrowLeftIcon, FileIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import type { SupervisedTask } from "../supervision/model.ts";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import { attachmentName, isWorkspaceUpload } from "../timeline/attachments.ts";
import { outputFileKey } from "../timeline/session-file-read.ts";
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
  tasks: readonly SupervisedTask[];
  selectedPath: string | null;
  selected: ReturnType<typeof resolvePanelFile>;
  /** The server listed this workspace's tree (T-0417) — plain files preview. */
  workspaceListed?: boolean | undefined;
  /**
   * The folder's top-level entries (T-0695, N4-F04): a Chat's drawer shows
   * only Outputs, so user-supplied inputs living beside the model's files
   * need their own section — clearly apart from what the Session produced.
   * Null when the tree is unavailable.
   */
  folderEntries?: readonly WorkspaceTreeEntry[] | null | undefined;
  onSelectPath: (path: string | null) => void;
  onOpenDelivered: (reference: string) => void;
  onOpenTask?: ((taskId: string) => void) | undefined;
  /** Chat's file-outputs permission entry (T-E); absent in Code. */
  headerNote?: React.ReactNode | undefined;
  renderBackgroundRuns?:
    ((emptyOutputs?: React.ReactNode) => React.ReactNode) | undefined;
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

  const written = props.changes.filter(
    (change) => change.operation !== "delete",
  );
  const root = props.workspaceRoot ?? "";
  const writtenHere = new Set(
    written.map((change) => outputFileKey(change.path, root)),
  );
  const taskOutputs = props.tasks.filter((task) => task.outputFiles.length);
  // Plain files the user already had in the folder: not this Session's
  // writes or sends (one listing each), never directories or dot-internals.
  const folderInputs = (props.folderEntries ?? []).filter(
    (entry) =>
      entry.kind === "file" &&
      !entry.name.startsWith(".") &&
      !writtenHere.has(outputFileKey(entry.path, root)) &&
      !props.delivered.some(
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
      <div className={styles.stack}>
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

  if (
    !written.length &&
    !props.delivered.length &&
    !taskOutputs.length &&
    !folderInputs.length
  ) {
    const empty = (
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
    );
    return (
      <div className={styles.stack}>
        {props.headerNote}
        {props.renderBackgroundRuns ? props.renderBackgroundRuns(empty) : empty}
      </div>
    );
  }

  return (
    <div className={styles.stack}>
      {props.headerNote}
      {props.renderBackgroundRuns?.()}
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

      {props.delivered.length ? (
        <section className={styles.section} aria-labelledby="outputs-delivered">
          <div className={styles.sectionTitle}>
            <h3 id="outputs-delivered">{t("Sent to you")}</h3>
            <span>{props.delivered.length}</span>
          </div>
          <ul className={styles.rows}>
            {props.delivered.map((reference) => (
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

      {taskOutputs.length ? (
        <section className={styles.section} aria-labelledby="outputs-tasks">
          <div className={styles.sectionTitle}>
            <h3 id="outputs-tasks">{t("From background tasks")}</h3>
            <span>{taskOutputs.length}</span>
          </div>
          <ul className={styles.rows}>
            {taskOutputs.map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  className={styles.row}
                  disabled={!props.onOpenTask}
                  onClick={() => props.onOpenTask?.(task.id)}
                >
                  <FileIcon />
                  <span className={styles.rowText}>
                    <strong>{task.title}</strong>
                    <small>
                      {task.outputFiles.map(attachmentName).join(", ")}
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

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
