import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  validForkChatId,
  type WorkspaceSnapshot,
} from "@octos-org/octoscode-client/history";
import { CloseButton } from "../../ui/CloseButton.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import type { ConversationCheckpoint, EditMessage } from "./checkpoints.ts";
import type { HistoryBinding, HistoryMode } from "./history-binding.ts";
import { HistoryCoordinator } from "./history-coordinator.ts";
import styles from "./HistoryDialog.module.css";
import { useUiText } from "../preferences/ui-text.tsx";

export interface HistoryDialogProps {
  mode: HistoryMode;
  binding: HistoryBinding;
  onClose: () => void;
  editMessage?: EditMessage | undefined;
  editBlocked?: string | null;
  worktreeSupported?: boolean;
  onEditReady?: (fork: string) => void;
  onOpenFork?: (fork: string, options?: { worktree?: boolean }) => void;
}

/** Selection is presentation only; the binding owns every asynchronous result. */
export function HistoryDialog(props: HistoryDialogProps) {
  return (
    <BoundHistoryDialog
      key={`${props.binding.authorityKey}:${props.mode}`}
      {...props}
    />
  );
}

function BoundHistoryDialog({
  mode,
  binding,
  onClose,
  editMessage,
  editBlocked,
  worktreeSupported = false,
  onEditReady,
  onOpenFork,
}: HistoryDialogProps) {
  const t = useUiText();
  const coordinator = useMemo(
    () => new HistoryCoordinator(binding, mode, editMessage),
    [binding, mode, editMessage],
  );
  const state = useSyncExternalStore(
    coordinator.subscribe,
    coordinator.getSnapshot,
    coordinator.getSnapshot,
  );
  const { snapshots, checkpoints, loading, mutating, error, notice } = state;
  const [selectedSnapshot, setSelectedSnapshot] =
    useState<WorkspaceSnapshot | null>(null);
  const [pickedCheckpoint, setSelectedCheckpoint] =
    useState<ConversationCheckpoint | null>(null);
  const selectedCheckpoint = editMessage
    ? (checkpoints[0] ?? null)
    : pickedCheckpoint;
  const [branchName, setBranchName] = useState("");
  const [forkInWorktree, setForkInWorktree] = useState(false);
  const locked =
    Boolean(state.blockedReason || editBlocked) ||
    loading ||
    mutating ||
    state.completed ||
    state.uncertain ||
    state.canRetryRefresh;

  useEffect(() => {
    void coordinator.load();
    return () => coordinator.cancelLoad();
  }, [coordinator]);

  const notified = useRef(false);
  useEffect(() => {
    if (
      !notified.current &&
      editMessage &&
      state.completed &&
      state.prefillApplied &&
      state.forkedSessionId
    ) {
      notified.current = true;
      onEditReady?.(state.forkedSessionId);
    }
  }, [
    editMessage,
    state.completed,
    state.prefillApplied,
    state.forkedSessionId,
    onEditReady,
  ]);

  async function apply() {
    if (locked) return;
    if (mode === "undo" && selectedSnapshot)
      await coordinator.apply({ mode, snapshotId: selectedSnapshot.id });
    else if (mode === "rewind" && selectedCheckpoint)
      await coordinator.apply({ mode, checkpoint: selectedCheckpoint });
    else if (mode === "fork")
      await coordinator.apply({ mode, name: branchName });
    if (coordinator.getSnapshot().completed) {
      setSelectedSnapshot(null);
      setSelectedCheckpoint(null);
    }
  }

  const title = editMessage
    ? "Edit and resend"
    : mode === "undo"
      ? "Undo workspace changes"
      : mode === "rewind"
        ? "Rewind conversation"
        : "Fork conversation";
  const canOpenFork = Boolean(
    !editMessage &&
    mode === "fork" &&
    state.completed &&
    state.forkedSessionId &&
    onOpenFork,
  );
  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.dialog!}
      labelledBy="history-dialog-title"
      onEscape={() => {
        if (!mutating) onClose();
      }}
    >
      <header className={styles.header}>
        <h2 id="history-dialog-title">{t(title)}</h2>
        <CloseButton
          label={t("Close history")}
          disabled={mutating}
          onClick={onClose}
        />
      </header>
      <p>
        {editMessage
          ? t(
              "Keep this conversation and rewind a new branch to before this turn. Edit the draft there and send it when ready.",
            )
          : mode === "undo"
            ? t(
                "Restore server-owned files to a saved snapshot. This can replace workspace changes; conversation messages are not rewound.",
              )
            : mode === "rewind"
              ? t(
                  "Remove the selected user-rooted thread and all later user turns, then edit and resend its initial prompt. Workspace files and unthreaded system messages are not restored or removed.",
                )
              : forkInWorktree
                ? t(
                    "Copy the conversation into a new session with its own isolated Git worktree branch.",
                  )
                : t(
                    "Copy the conversation into a new session in the same workspace. This does not create a Git worktree or a workspace copy.",
                  )}
      </p>
      {loading ? <p role="status">{t("Loading server history…")}</p> : null}
      {state.blockedReason || editBlocked ? (
        <p role="status">{editBlocked || t(state.blockedReason!)}</p>
      ) : null}
      {mutating ? (
        <p role="status">{t("Applying and refreshing the owning Session…")}</p>
      ) : null}
      {mode === "undo" ? (
        <div className={styles.rows}>
          {snapshots && !snapshots.enabled ? (
            <p>
              {t(
                "Automatic snapshots are disabled. Existing snapshots remain available.",
              )}
            </p>
          ) : null}
          {!loading && !snapshots?.snapshots.length ? (
            <p>{t("No workspace snapshots available.")}</p>
          ) : null}
          {snapshots?.snapshots.map((snapshot) => (
            <button
              key={snapshot.id}
              type="button"
              disabled={locked || !snapshots.available}
              onClick={() => setSelectedSnapshot(snapshot)}
            >
              {snapshot.label || snapshot.id} ·{" "}
              {new Date(snapshot.timestamp_unix * 1000).toLocaleString()}
            </button>
          ))}
        </div>
      ) : editMessage ? (
        <blockquote>{editMessage.body}</blockquote>
      ) : mode === "rewind" ? (
        <div className={styles.rows}>
          {!loading && !checkpoints.length ? (
            <p>{t("No user turns to rewind.")}</p>
          ) : null}
          {checkpoints.map((checkpoint) => (
            <button
              key={checkpoint.key}
              type="button"
              disabled={locked}
              onClick={() => setSelectedCheckpoint(checkpoint)}
            >
              #{checkpoint.checkpoint} ·{" "}
              {checkpoint.preview || t("(attachment prompt)")}
            </button>
          ))}
        </div>
      ) : (
        <section>
          <label>
            {t("New conversation name")}
            <input
              aria-label={t("New conversation name")}
              value={branchName}
              onChange={(event) => setBranchName(event.target.value)}
              disabled={locked}
            />
          </label>
          <p>
            {t(
              "Up to 50 UTF-8 bytes. No #, :, /, control characters, or the reserved name “default”.",
            )}
          </p>
          {worktreeSupported ? (
            <label>
              <input
                type="checkbox"
                checked={forkInWorktree}
                disabled={locked}
                onChange={(event) => setForkInWorktree(event.target.checked)}
              />{" "}
              {t("Fork into isolated Git worktree")}
            </label>
          ) : null}
          <button
            type="button"
            disabled={locked || !validForkChatId(branchName)}
            onClick={() => void apply()}
          >
            {t("Create conversation fork")}
          </button>
        </section>
      )}
      {!state.completed && (selectedSnapshot || selectedCheckpoint) ? (
        <section
          className={styles.confirm}
          aria-label={t("Confirm history change")}
        >
          <p>
            {selectedSnapshot
              ? t("Restore “{value0}” in this workspace?", {
                  value0: String(selectedSnapshot.label || selectedSnapshot.id),
                })
              : t("Rewind to checkpoint #{value0}?", {
                  value0: String(selectedCheckpoint!.checkpoint),
                })}
          </p>
          {selectedCheckpoint?.mediaCount ? (
            <p>
              {t(
                "The prompt contained attachments; reattach them before resending.",
              )}
            </p>
          ) : null}
          {selectedCheckpoint && selectedCheckpoint.userMessageCount > 1 ? (
            <p>
              {t("This turn contains") + " "}
              {selectedCheckpoint.userMessageCount}
              {" " +
                t(
                  "user messages. They belong to one thread and will be removed together.",
                )}
            </p>
          ) : null}
          <div className={styles.confirmActions}>
            <button
              type="button"
              disabled={locked}
              onClick={() => void apply()}
            >
              {editMessage ? (
                t("Edit in new branch")
              ) : (
                <>
                  {t("Confirm")}{" "}
                  {mode === "undo"
                    ? t("workspace restore")
                    : t("conversation rewind")}
                </>
              )}
            </button>
            <button
              type="button"
              disabled={mutating}
              onClick={() => {
                if (editMessage) {
                  onClose();
                  return;
                }
                setSelectedSnapshot(null);
                setSelectedCheckpoint(null);
              }}
            >
              {t("Cancel")}
            </button>
          </div>
        </section>
      ) : null}
      {notice ? <p role="status">{t(notice)}</p> : null}
      {error ? <p role="alert">{t(error)}</p> : null}
      {state.forkedSessionId ? (
        <p className={styles.scope}>
          {t("Fork:") + " "}
          {state.forkedSessionId}
        </p>
      ) : null}
      {canOpenFork ? (
        <button
          type="button"
          onClick={() =>
            onOpenFork?.(state.forkedSessionId!, {
              worktree: worktreeSupported && forkInWorktree,
            })
          }
        >
          {t("Open fork")}
        </button>
      ) : null}
      {editMessage &&
        state.completed &&
        state.prefillApplied &&
        state.forkedSessionId && (
          <button
            type="button"
            onClick={() => onEditReady?.(state.forkedSessionId!)}
          >
            {t("Open edited branch")}
          </button>
        )}
      {state.prefill !== null && !state.prefillApplied ? (
        <label>
          {t("Rewound prompt (your existing draft was preserved)")}
          <textarea readOnly value={state.prefill} rows={5} />
        </label>
      ) : null}
      {state.canRetryRefresh ? (
        <button
          type="button"
          disabled={mutating || !binding.isCurrent()}
          onClick={() => void coordinator.retryRefresh()}
        >
          {t("Retry Session refresh")}
        </button>
      ) : !state.completed && !state.uncertain ? (
        <button
          type="button"
          disabled={loading || mutating || !binding.isCurrent()}
          onClick={() => void coordinator.load()}
        >
          {t("Reload history")}
        </button>
      ) : null}
    </ModalSurface>
  );
}
