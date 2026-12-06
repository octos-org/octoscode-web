import { useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import type { SessionWorktreeState } from "./use-session-worktree.ts";
import styles from "./SessionWorktreeCard.module.css";

interface SessionWorktreeCardProps {
  worktree: SessionWorktreeState;
  turnActive?: boolean;
}

export function SessionWorktreeCard({
  worktree,
  turnActive = false,
}: SessionWorktreeCardProps) {
  const t = useUiText();
  const [commitMessage, setCommitMessage] = useState("");
  const [cleanupAfter, setCleanupAfter] = useState(false);

  if (!worktree.supported) return null;

  const info = worktree.info;
  const locked = worktree.busy || turnActive;

  const renderNotice = () => {
    if (!worktree.notice) return null;
    const [kind, branch = ""] = worktree.notice.split(":");
    if (kind === "created") {
      return (
        <p className={styles.status} role="status">
          {t("Isolated worktree ready on branch {branch}.", { branch })}
        </p>
      );
    }
    if (kind === "merged") {
      return (
        <p className={styles.status} role="status">
          {t("Merged branch {branch} into the main workspace.", { branch })}
        </p>
      );
    }
    if (kind === "kept_branch") {
      return (
        <p className={styles.status} role="status">
          {t(
            "Saved changes on branch {branch}. Merge it in the main workspace when ready.",
            { branch },
          )}
        </p>
      );
    }
    if (kind === "cleaned") {
      return (
        <p className={styles.status} role="status">
          {t("Cleaned up isolated worktree ({branch}).", { branch })}
        </p>
      );
    }
    return null;
  };

  const renderError = () => {
    if (!worktree.error) return null;
    const branch = worktree.errorBranch ?? info?.branch ?? "";
    if (worktree.errorKind === "not_git_repository") {
      return (
        <p className={styles.error} role="alert">
          {t("This workspace is not a Git repository.")}
        </p>
      );
    }
    if (worktree.errorKind === "empty_git_repository") {
      return (
        <p className={styles.error} role="alert">
          {t("Create an initial commit before using an isolated Git worktree.")}
        </p>
      );
    }
    if (worktree.errorKind === "parent_dirty") {
      return (
        <p className={styles.error} role="alert">
          {t(
            "Main workspace has uncommitted changes. Your work was preserved on branch {branch} — commit or stash main, then run git merge {branch}.",
            { branch },
          )}
        </p>
      );
    }
    if (worktree.errorKind === "merge_conflict") {
      return (
        <p className={styles.error} role="alert">
          {t(
            "Merge conflicted with the main workspace. Main was left untouched and branch {branch} was preserved — resolve manually with git merge {branch}.",
            { branch },
          )}
        </p>
      );
    }
    if (worktree.errorKind === "turn_in_progress") {
      return (
        <p className={styles.error} role="alert">
          {t(
            "Wait for the current turn to finish before changing the worktree.",
          )}
        </p>
      );
    }
    if (worktree.errorKind === "worktree_dirty") {
      return (
        <div className={styles.errorBlock} role="alert">
          <p className={styles.error}>
            {t(
              "Worktree has uncommitted or un-handed-back changes. Hand back first, or force discard.",
            )}
          </p>
          <button
            type="button"
            className={styles.dangerButton}
            disabled={locked}
            onClick={() => void worktree.cleanup({ force: true })}
          >
            {t("Force discard worktree")}
          </button>
        </div>
      );
    }
    return (
      <p className={styles.error} role="alert">
        {worktree.error}
      </p>
    );
  };

  if (!info || !info.active) {
    return (
      <section className={styles.card} aria-label={t("Isolated Git worktree")}>
        <div className={styles.header}>
          <span className={styles.title}>{t("Isolated Git worktree")}</span>
          <button
            type="button"
            className={styles.actionButton}
            disabled={locked}
            onClick={() => void worktree.create()}
          >
            {worktree.busy
              ? t("Creating worktree…")
              : t("Isolate in Git worktree")}
          </button>
        </div>
        {info?.state === "cleaned" ? (
          <p className={styles.meta}>
            {t("Previous worktree cleaned (branch {branch}).", {
              branch: info.branch,
            })}
          </p>
        ) : (
          <p className={styles.meta}>
            {t(
              "Isolate edits on a separate Git branch so parallel sessions do not overwrite each other.",
            )}
          </p>
        )}
        {renderNotice()}
        {renderError()}
      </section>
    );
  }

  const summaryParts: string[] = [];
  if (info.aheadCommits > 0) {
    summaryParts.push(t("{count} commits ahead", { count: info.aheadCommits }));
  }
  if (info.stagedCount > 0) {
    summaryParts.push(t("{count} staged", { count: info.stagedCount }));
  }
  if (info.unstagedCount > 0) {
    summaryParts.push(t("{count} unstaged", { count: info.unstagedCount }));
  }
  if (info.untrackedCount > 0) {
    summaryParts.push(t("{count} untracked", { count: info.untrackedCount }));
  }

  return (
    <section className={styles.card} aria-label={t("Isolated Git worktree")}>
      <div className={styles.header}>
        <span className={styles.title}>{t("Isolated Git worktree")}</span>
        <code className={styles.branch}>{info.branch}</code>
      </div>
      <p className={styles.meta}>
        {info.baseBranch
          ? t("From {branch}", { branch: info.baseBranch })
          : t("Detached base")}
        {" · "}
        {summaryParts.length ? summaryParts.join(" · ") : t("No changes yet")}
      </p>
      {info.dirty ? (
        <label className={styles.field}>
          <span>{t("Handoff commit message (optional)")}</span>
          <input
            type="text"
            value={commitMessage}
            disabled={locked}
            placeholder={t("Octos worktree handoff")}
            onChange={(event) => setCommitMessage(event.target.value)}
          />
        </label>
      ) : null}
      <label className={styles.checkbox}>
        <input
          type="checkbox"
          checked={cleanupAfter}
          disabled={locked}
          onChange={(event) => setCleanupAfter(event.target.checked)}
        />
        <span>{t("Clean up worktree after handoff")}</span>
      </label>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primaryButton}
          disabled={locked}
          onClick={() =>
            void worktree
              .handoff("merge", {
                commitMessage,
                cleanup: cleanupAfter,
              })
              .then((ok) => {
                if (ok) setCommitMessage("");
              })
          }
        >
          {t("Merge to main")}
        </button>
        <button
          type="button"
          className={styles.actionButton}
          disabled={locked}
          onClick={() =>
            void worktree
              .handoff("keep_branch", {
                commitMessage,
                cleanup: cleanupAfter,
              })
              .then((ok) => {
                if (ok) setCommitMessage("");
              })
          }
        >
          {t("Keep on branch")}
        </button>
        <button
          type="button"
          className={styles.quietButton}
          disabled={locked}
          onClick={() => void worktree.cleanup({ force: false })}
        >
          {t("Clean up")}
        </button>
      </div>
      {renderNotice()}
      {renderError()}
    </section>
  );
}
