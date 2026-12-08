import { useId, useMemo, useSyncExternalStore } from "react";
import { TurnCommit } from "./TurnCommit.tsx";
import { SessionWorktreeCard } from "./SessionWorktreeCard.tsx";
import type { SessionWorktreeState } from "./use-session-worktree.ts";
import { SessionRemoteCard } from "./SessionRemoteCard.tsx";
import type { SessionRemoteState } from "./use-session-remote.ts";
import type {
  TurnCommitCommands,
  DiffPreviewLine,
} from "@octos-org/octoscode-client/protocol";
import type { DiffReviewRuntimeState } from "./use-coding-safety.ts";
import {
  grammarLoadCount,
  subscribeGrammarLoaded,
} from "../markdown/highlight.ts";
import {
  canDecorateDiff,
  decorateDiffHunk,
  diffKind,
  diffLanguage,
  type DiffToken,
} from "./diff-presentation.ts";
import styles from "./ChangesView.module.css";
import { useUiText } from "../preferences/ui-text.tsx";
import type { SessionFileChange } from "../side-panel/session-changes.ts";

interface ChangesViewProps {
  branchAtOpen?: string | null;
  turnCommit?: TurnCommitCommands | null;
  worktree?: SessionWorktreeState | null;
  remote?: SessionRemoteState | null;
  onFixChecks?: ((prompt: string) => void) | null;
  turnActive?: boolean;
  state: DiffReviewRuntimeState;
  /** Files this Session's tools touched, newest first. */
  changes: readonly SessionFileChange[];
  /** The latest turn's file changes were undone; the list above is still the record. */
  undone?: boolean;
  selectedPath: string | null;
  onOpenChange: (change: SessionFileChange) => void;
  onRefresh: () => void;
  onScopeChange: (scope: "turn" | "workspace") => void;
  onCompose: (() => void) | null;
}

/**
 * The session panel's Changes tab: what this Session changed and the diff
 * Core kept for it, beside the conversation rather than over it.
 */
export function ChangesView({
  branchAtOpen,
  turnCommit,
  worktree,
  remote,
  onFixChecks = null,
  turnActive = false,
  state,
  changes,
  undone = false,
  selectedPath,
  onOpenChange,
  onRefresh,
  onScopeChange,
  onCompose,
}: ChangesViewProps) {
  const t = useUiText();
  const titleId = useId();
  const totals = useMemo(() => {
    let additions = 0;
    let deletions = 0;
    for (const file of state.result?.preview.files ?? []) {
      for (const hunk of file.hunks) {
        for (const line of hunk.lines) {
          if (diffKind(line.kind) === "added") additions += 1;
          if (diffKind(line.kind) === "removed") deletions += 1;
        }
      }
    }
    return { additions, deletions };
  }, [state.result]);
  const grammarVersion = useSyncExternalStore(
    subscribeGrammarLoaded,
    grammarLoadCount,
    grammarLoadCount,
  );
  const decorations = useMemo(() => {
    const files = state.result?.preview.files;
    if (!files || !canDecorateDiff(files)) return undefined;
    return files.map((file) =>
      file.hunks.map((hunk) =>
        decorateDiffHunk(hunk.lines, diffLanguage(file.path)),
      ),
    );
  }, [state.result, grammarVersion]);

  const preview = state.result?.preview;
  const commitCommands = state.scope === "turn" ? turnCommit : null;
  const shownPreview = state.scope === "turn" ? preview?.preview_id : null;

  return (
    <div className={styles.root}>
      <div className={styles.toolbar}>
        <div
          className={styles.scope}
          role="group"
          aria-label={t("Changes scope")}
        >
          <button
            type="button"
            aria-pressed={state.scope === "turn"}
            disabled={!state.available}
            onClick={() => onScopeChange("turn")}
          >
            {t("This session")}
          </button>
          <button
            type="button"
            aria-pressed={state.scope === "workspace"}
            disabled={!state.workspaceAvailable}
            title={t(
              state.workspaceAvailable
                ? "Workspace uncommitted changes"
                : "This server does not support uncommitted Git changes.",
            )}
            onClick={() => onScopeChange("workspace")}
          >
            {t("Uncommitted (Git)")}
          </button>
        </div>
        <button
          type="button"
          className={styles.refresh}
          onClick={onRefresh}
          disabled={state.loading}
        >
          {t("Refresh")}
        </button>
      </div>
      {worktree?.supported ? (
        <SessionWorktreeCard worktree={worktree} turnActive={turnActive} />
      ) : null}
      {remote?.supported ? (
        <SessionRemoteCard
          remote={remote}
          turnActive={turnActive}
          onFixChecks={onFixChecks}
        />
      ) : null}
      {branchAtOpen && !commitCommands && !worktree?.info?.active && (
        <small>
          {t("Git branch when this session opened: {branch}", {
            branch: branchAtOpen,
          })}
        </small>
      )}
      {commitCommands && (
        <TurnCommit key={commitCommands.turnId} commands={commitCommands} />
      )}
      {!state.workspaceAvailable ? (
        <p className={styles.plainNotice}>
          {t("This server does not support uncommitted Git changes.")}
        </p>
      ) : null}
      {undone && state.scope === "turn" && changes.length ? (
        <p className={styles.plainNotice}>
          {t(
            state.workspaceAvailable
              ? "The latest turn's file changes were undone. This list is what Octos recorded in this session; Uncommitted (Git) shows the files as they are now."
              : "The latest turn's file changes were undone. This list is what Octos recorded in this session, not the files as they are now.",
          )}
        </p>
      ) : null}
      {state.scope === "turn" ? (
        changes.length ? (
          <ul
            className={styles.changed}
            aria-label={t("Changed in this session")}
          >
            {changes.map((change) => (
              <li key={change.path}>
                <button
                  type="button"
                  aria-current={
                    selectedPath
                      ? change.path === selectedPath &&
                        change.previewId === shownPreview &&
                        !state.loading
                      : change.previewId && change.previewId === shownPreview
                        ? "true"
                        : undefined
                  }
                  disabled={!change.previewId || !state.available}
                  title={
                    change.previewId
                      ? change.path
                      : t("The server kept no diff for this change.")
                  }
                  onClick={() => onOpenChange(change)}
                >
                  <strong className={styles.changedPath}>
                    {t("{operation}: {path}", {
                      operation: t(operationLabel(change.operation)),
                      path: change.path,
                    })}
                  </strong>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.plainNotice}>
            {t("Files Octos changes in this session show here.")}
          </p>
        )
      ) : (
        <>
          <p className={styles.plainNotice}>
            {t(
              "Includes staged, unstaged and untracked files. Changes may come from other sessions.",
            )}
          </p>
          {state.result?.git ? (
            <p className={styles.plainNotice}>
              {t(
                "Git: {branch} · {staged} staged · {unstaged} unstaged · {untracked} untracked",
                {
                  branch: state.result.git.branch
                    ? state.result.git.branch
                    : state.result.git.detached
                      ? t("detached HEAD")
                      : t("unborn branch"),
                  staged: state.result.git.staged_count,
                  unstaged: state.result.git.unstaged_count,
                  untracked: state.result.git.untracked_count,
                },
              )}
              {state.result.git.truncated
                ? ` · ${t("Diff truncated to server size limit.")}`
                : ""}
            </p>
          ) : null}
        </>
      )}
      <section className={styles.preview} aria-labelledby={titleId}>
        <header className={styles.previewHeader}>
          <h3 id={titleId} title={preview?.title}>
            {state.scope === "workspace" && state.result?.git
              ? state.result.git.branch
                ? t("Uncommitted changes ({branch})", {
                    branch: state.result.git.branch,
                  })
                : state.result.git.detached
                  ? t("Uncommitted changes (detached HEAD)")
                  : t("Uncommitted changes")
              : (preview?.title ?? t("Review changes"))}
          </h3>
          {state.result ? (
            <span className="diff-totals">
              <strong>+{totals.additions}</strong>
              <em>−{totals.deletions}</em>
            </span>
          ) : null}
        </header>
        {Boolean(preview?.files.length) &&
        !decorations &&
        !state.loading &&
        !state.error ? (
          <p className={styles.plainNotice}>
            {t("Large preview shown as plain text. All lines are included.")}
          </p>
        ) : null}
        {state.loading ? (
          <div className="review-empty" role="status">
            {t("Loading the server snapshot…")}
          </div>
        ) : state.scope === "workspace" &&
          state.errorKind === "not_git_repository" ? (
          <div className="review-empty" role="status">
            {t("This workspace is not a Git repository.")}
          </div>
        ) : state.scope === "workspace" &&
          state.errorKind === "git_unavailable" ? (
          <div className="review-empty" role="status">
            {t("Git is not available on this server.")}
          </div>
        ) : state.error ? (
          <div className="review-empty review-error" role="alert">
            <strong>{t("Preview unavailable")}</strong>
            <span>{state.error}</span>
          </div>
        ) : !preview?.files.length ? (
          <div className="review-empty">
            {t(
              state.scope === "workspace"
                ? "Working tree has no uncommitted Git changes."
                : !preview
                  ? state.workspaceAvailable
                    ? "No session change preview yet. You can also inspect uncommitted Git changes."
                    : !changes.length
                      ? "No session change preview yet."
                      : state.available &&
                          changes.some((change) => change.previewId)
                        ? "No session change preview is available. Select a changed file above, or check the files in your workspace."
                        : "No session change preview is available. Check the files in your workspace."
                  : "The preview is ready, but it contains no changed files.",
            )}
          </div>
        ) : (
          preview.files.map((file, index) => (
            <details className="diff-file" key={`${file.path}:${index}`} open>
              <summary>
                <strong title={file.path}>
                  {t("{status}: {path}", {
                    status: t(diffStatusLabel(file.status)),
                    path: file.path,
                  })}
                </strong>
                {file.old_path ? (
                  <small>
                    {t("from") + " "}
                    {file.old_path}
                  </small>
                ) : null}
              </summary>
              {file.hunks.length ? (
                file.hunks.map((hunk, hunkIndex) => (
                  <section
                    className="diff-hunk"
                    tabIndex={0}
                    key={`${hunk.header}:${hunkIndex}`}
                  >
                    <code className="diff-hunk-header">{hunk.header}</code>
                    <div className="diff-lines" role="table">
                      <div className="sr-only" role="rowgroup">
                        <div role="row">
                          <span role="columnheader">{t("Old line")}</span>
                          <span role="columnheader">{t("New line")}</span>
                          <span role="columnheader">{t("Change")}</span>
                          <span role="columnheader">{t("Code")}</span>
                        </div>
                      </div>
                      <div role="rowgroup">
                        {hunk.lines.map((line, lineIndex) => (
                          <DiffLine
                            key={`${lineIndex}:${line.old_line ?? ""}:${line.new_line ?? ""}`}
                            line={line}
                            tokens={
                              decorations?.[index]?.[hunkIndex]?.[lineIndex]
                            }
                          />
                        ))}
                      </div>
                    </div>
                  </section>
                ))
              ) : (
                <div className="diff-unavailable">
                  {t("Line-level diff unavailable for this mutation.")}
                </div>
              )}
            </details>
          ))
        )}
      </section>
      {onCompose ? (
        <footer>
          <button
            type="button"
            className="button button-sm"
            onClick={onCompose}
          >
            {t("Back to conversation")}
          </button>
        </footer>
      ) : null}
    </div>
  );
}

function DiffLine({
  line,
  tokens,
}: {
  line: DiffPreviewLine;
  tokens: DiffToken[] | undefined;
}) {
  const kind = diffKind(line.kind);
  const t = useUiText();
  return (
    <div className={`diff-line diff-${kind}`} role="row">
      <span role="cell">{line.old_line ?? ""}</span>
      <span role="cell">{line.new_line ?? ""}</span>
      <span
        className="diff-prefix"
        role="cell"
        aria-label={t(
          {
            added: "Added line",
            removed: "Removed line",
            context: "Unchanged line",
          }[kind],
        )}
      >
        {kind === "added" ? "+" : kind === "removed" ? "−" : " "}
      </span>
      <code role="cell" className={styles.code}>
        {tokens?.length
          ? tokens.map((token, index) => (
              <span
                key={index}
                className={`${token.className}${token.changed ? ` ${styles.changedWord}` : ""}`}
              >
                {token.content}
              </span>
            ))
          : line.content}
      </code>
    </div>
  );
}

/** English source text for a diff file's status, for `useUiText`. */
function diffStatusLabel(status: string) {
  switch (status) {
    case "added":
      return "New";
    case "deleted":
      return "Deleted";
    case "renamed":
      return "Renamed";
    default:
      return "Edited";
  }
}

function operationLabel(operation: SessionFileChange["operation"]) {
  switch (operation) {
    case "create":
      return "New";
    case "write":
      return "Written";
    case "delete":
      return "Deleted";
    default:
      return "Edited";
  }
}
