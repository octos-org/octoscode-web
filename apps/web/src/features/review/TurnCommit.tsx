import { useEffect, useRef, useState } from "react";
import {
  OctosUiProtocolError,
  type CommitReview,
  type CommitReceipt,
  type TurnCommitCommands,
} from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./ChangesView.module.css";

const errors: Readonly<Record<string, string>> = {
  turn_commit_no_repo: "This workspace has no Git repository.",
  turn_commit_unavailable:
    "Git cannot isolate this turn’s changes for a commit.",
  turn_commit_no_changes: "This turn has no recorded changes to commit.",
  turn_commit_stale: "The files or branch changed. Review this turn again.",
  turn_commit_denied: "This session does not have permission to commit.",
  turn_commit_branch_exists: "That branch already exists. Choose a new name.",
  turn_commit_invalid_branch: "Enter a valid Git branch name.",
  turn_commit_invalid_message: "Enter a commit message of at most 4 KiB.",
  turn_commit_identity_missing:
    "Configure your local Git name and email, then try again.",
};

export function TurnCommit({ commands }: { commands: TurnCommitCommands }) {
  const t = useUiText();
  const [review, setReview] = useState<CommitReview | null>(null);
  const [receipt, setReceipt] = useState<CommitReceipt | null>(null);
  const [message, setMessage] = useState("");
  const [branch, setBranch] = useState("");
  const [newBranch, setNewBranch] = useState(false);
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [notice, setNotice] = useState("");
  const busy = useRef(false);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const firstFile = useRef<HTMLElement>(null);
  const receiptStatus = useRef<HTMLParagraphElement>(null);

  // Opening the form replaces its trigger, and a receipt replaces the form:
  // move focus explicitly instead of letting either transition drop to body.
  // A disclosure is focusable AND announced by Orca; a static heading is not.
  useEffect(() => {
    if (review) firstFile.current?.focus();
  }, [review]);
  useEffect(() => {
    if (receipt) receiptStatus.current?.focus();
  }, [receipt]);

  function cancelReview() {
    setReview(null);
    setNotice("");
    requestAnimationFrame(() => reviewButton.current?.focus());
  }

  function clearBranchError() {
    if (
      notice === "turn_commit_branch_exists" ||
      notice === "turn_commit_invalid_branch"
    )
      setNotice("");
  }

  async function perform(confirm: boolean) {
    if (busy.current || (confirm && !review)) return;
    busy.current = true;
    setPending(true);
    setNotice("");
    try {
      const result =
        confirm && review
          ? await commands.apply(review, message, newBranch ? branch : null)
          : await commands.prepare();
      setUncertain(false);
      if ("commit" in result) {
        setReceipt(result);
        setReview(null);
      } else {
        setReview(result);
        setMessage(result.suggested_message);
        setNewBranch(false);
        setBranch("");
      }
    } catch (error) {
      const data: unknown =
        error instanceof OctosUiProtocolError ? error.data : null;
      const kind =
        data &&
        typeof data === "object" &&
        "kind" in data &&
        typeof data.kind === "string"
          ? data.kind
          : "";
      const known = Object.hasOwn(errors, kind) ? errors[kind] : undefined;
      setUncertain(confirm && !known);
      if (
        known &&
        ![
          "turn_commit_branch_exists",
          "turn_commit_invalid_branch",
          "turn_commit_invalid_message",
          "turn_commit_identity_missing",
        ].includes(kind)
      )
        setReview(null);
      setNotice(
        known
          ? kind
          : confirm
            ? "Commit status is unknown. Retry to retrieve the result."
            : "Could not load the commit review. Try again.",
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  if (receipt)
    return (
      <p role="status" ref={receiptStatus} tabIndex={-1}>
        {t("Committed {commit} on {branch}.", {
          commit: receipt.commit.slice(0, 12),
          branch: receipt.branch,
        })}
      </p>
    );
  const locked = pending || uncertain;
  const validMessage =
    message.trim() &&
    !message.includes("\0") &&
    new TextEncoder().encode(message).length <= 4096;
  return (
    <section
      className={styles.commit}
      aria-label={t("Local Git commit")}
      onKeyDown={(event) => {
        if (event.key === "Escape" && review && !pending && !uncertain) {
          // Cancel this form, not the whole Session panel behind it.
          event.preventDefault();
          event.stopPropagation();
          cancelReview();
        }
      }}
    >
      {notice && <p role="alert">{t(errors[notice] ?? notice)}</p>}
      {!review ? (
        <button
          ref={reviewButton}
          type="button"
          className={styles.refresh}
          disabled={pending}
          onClick={() => void perform(false)}
        >
          {t("Review this turn for commit")}
        </button>
      ) : (
        <>
          <strong>{t("Recorded changes in the latest turn")}</strong>
          <small>
            {t("Based on {branch} at {head}", {
              branch: review.branch,
              head: review.head.slice(0, 12),
            })}
          </small>
          {review.files.map((file, index) => (
            <details key={file.path} open>
              <summary ref={index === 0 ? firstFile : undefined}>
                {file.path}
              </summary>
              <pre
                dir="ltr"
                tabIndex={0}
                title={t("Patch for {path}", { path: file.path })}
              >
                {file.patch}
              </pre>
            </details>
          ))}
          <label>
            {t("Commit message")}
            <textarea
              value={message}
              disabled={locked}
              onChange={(e) => {
                setMessage(e.target.value);
                if (notice === "turn_commit_invalid_message") setNotice("");
              }}
            />
          </label>
          <label>
            {t("Commit to")}
            <select
              value={newBranch ? "new" : "current"}
              disabled={locked}
              onChange={(e) => {
                setNewBranch(e.target.value === "new");
                clearBranchError();
              }}
            >
              <option value="current">
                {t("Current branch ({branch})", { branch: review.branch })}
              </option>
              <option value="new">{t("New local branch")}</option>
            </select>
          </label>
          {newBranch && (
            <>
              <label>
                {t("New branch name")}
                <input
                  value={branch}
                  disabled={locked}
                  onChange={(e) => {
                    setBranch(e.target.value);
                    clearBranchError();
                  }}
                />
              </label>
              <small>
                {t("Your checkout stays on {branch}.", {
                  branch: review.branch,
                })}
              </small>
            </>
          )}
          <div className={styles.scope}>
            <button
              type="button"
              disabled={
                pending || !validMessage || (newBranch && !branch.trim())
              }
              onClick={() => void perform(true)}
            >
              {t(uncertain ? "Retry confirmation" : "Confirm local commit")}
            </button>
            {!uncertain && (
              <button type="button" disabled={pending} onClick={cancelReview}>
                {t("Cancel")}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
