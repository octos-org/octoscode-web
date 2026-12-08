import { useState } from "react";
import type { CheckItem } from "@octos-org/octoscode-client/remote-pr";
import { useUiText, type UiText } from "../preferences/ui-text.tsx";
import type { SessionRemoteState } from "./use-session-remote.ts";
import styles from "./SessionWorktreeCard.module.css";

/** Core's `error.data.kind` in the reader's words; null keeps Core's message. */
function errorFor(kind: string | null, t: UiText): string | null {
  switch (kind) {
    case "read_only_session":
    case "team_seat_read_only":
      return t(
        "This session is read-only: it can't push or open pull requests.",
      );
    case "approval_denied":
      return t("The request was not approved, so nothing was sent.");
    case "policy_denied":
      return t(
        "This workspace's approval rules block it, so nothing was sent.",
      );
    case "credential_missing":
      return t(
        "Opening a pull request needs a forge token configured on the server.",
      );
    case "ssrf_blocked":
      return t(
        "The server is not allowed to reach this forge. Allow its host on the server first.",
      );
    case "remote_missing":
      return t("This workspace has no Git remote named origin.");
    case "invalid_remote":
      return t(
        "The Git remote origin is not a GitHub or Gitea address Octos can use.",
      );
    case "detached_head":
      return t("Check out a branch before pushing.");
    default:
      return null;
  }
}

function failing(item: CheckItem) {
  return [
    "failure",
    "timed_out",
    "cancelled",
    "action_required",
    "error",
  ].includes(item.conclusion ?? item.status);
}

/** A check's result in the reader's words; an unusual one stays as the forge said it. */
function checkResult(item: CheckItem, t: UiText) {
  const result = item.conclusion ?? item.status;
  if (result === "success") return t("Passed");
  if (failing(item)) return t("Failed");
  if (["pending", "queued", "in_progress"].includes(result))
    return t("Running");
  return result === "completed" ? t("finished") : result;
}

/** N191: push this session's branch, open its pull request, follow its CI. */
export function SessionRemoteCard({
  remote,
  turnActive,
  onFixChecks,
}: {
  remote: SessionRemoteState;
  turnActive: boolean;
  onFixChecks: ((prompt: string) => void) | null;
}) {
  const t = useUiText();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [draft, setDraft] = useState(false);
  const { status, pr, checks, busy, error } = remote;
  const locked = Boolean(busy) || turnActive;
  const writable = Boolean(status?.canWrite);
  const errorText = error ? (errorFor(error.kind, t) ?? error.message) : null;
  const failed = checks?.items.filter(failing) ?? [];

  return (
    <section className={styles.card} aria-label={t("Remote and pull request")}>
      <div className={styles.header}>
        <span className={styles.title}>{t("Remote and pull request")}</span>
        {status?.branch ? (
          <code className={styles.branch}>{status.branch}</code>
        ) : null}
      </div>
      {status ? (
        <p className={styles.meta}>
          {`${status.remote} · ${status.owner}/${status.repo} · ${
            status.forge === "github" ? "GitHub" : "Gitea"
          }`}
        </p>
      ) : null}
      {status && !writable ? (
        <p className={styles.meta}>{errorFor("read_only_session", t)}</p>
      ) : null}
      {status && writable && !status.tokenConfigured ? (
        <p className={styles.meta}>{errorFor("credential_missing", t)}</p>
      ) : null}
      {status && writable ? (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.actionButton}
            disabled={locked || !status.branch}
            onClick={() => void remote.push()}
          >
            {busy === "push" ? t("Pushing…") : t("Push branch")}
          </button>
          <button
            type="button"
            className={styles.quietButton}
            disabled={Boolean(busy)}
            onClick={() => void remote.refresh()}
          >
            {t("Refresh")}
          </button>
        </div>
      ) : null}
      {busy === "push" || busy === "create" ? (
        <p className={styles.status} role="status">
          {t(
            "Waiting for approval. Approve or deny the request in the conversation.",
          )}
        </p>
      ) : remote.pushed ? (
        <p className={styles.status} role="status">
          {t("Pushed {branch} to {remote}.", {
            branch: status?.branch ?? "",
            remote: status?.remote ?? "",
          })}
        </p>
      ) : null}
      {pr ? (
        <div className={styles.field}>
          {pr.url ? (
            <a href={pr.url} target="_blank" rel="noreferrer noopener">
              {`#${pr.number} ${pr.title}`}
            </a>
          ) : (
            <span>{`#${pr.number} ${pr.title}`}</span>
          )}
          <span className={styles.meta}>
            {`${pr.head} → ${pr.base} · ${
              pr.draft
                ? t("Draft")
                : pr.state === "open"
                  ? t("Open for review")
                  : pr.state === "closed"
                    ? t("Closed")
                    : pr.state
            }`}
          </span>
          {writable &&
          pr.headSha &&
          status?.branch === pr.head &&
          status.headSha !== pr.headSha ? (
            <span className={styles.meta}>
              {t(
                "The branch has commits the pull request doesn't have yet. Push to update it.",
              )}
            </span>
          ) : null}
          {checks ? (
            <span className={styles.meta} data-checks={checks.state}>
              {checks.state === "passing"
                ? t("CI passing ({passed} of {total})", {
                    passed: checks.passed,
                    total: checks.total,
                  })
                : checks.state === "failing"
                  ? t("CI failing ({failed} of {total})", {
                      failed: checks.failed,
                      total: checks.total,
                    })
                  : checks.state === "pending"
                    ? t("CI running ({pending} of {total})", {
                        pending: checks.pending,
                        total: checks.total,
                      })
                    : t("No CI checks")}
            </span>
          ) : null}
          {checks?.items.length ? (
            <ul aria-label={t("CI checks")}>
              {checks.items.map((item) => (
                <li key={item.name}>
                  {`${item.name}: ${checkResult(item, t)}`}
                  {item.url ? (
                    <>
                      {" "}
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        {t("Details")}
                      </a>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {failed.length && onFixChecks ? (
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={locked}
                onClick={() =>
                  onFixChecks(
                    t(
                      "CI is failing on pull request #{number} ({url}). Failing checks: {checks}. Find the cause, fix it and commit the fix. Don't push; I'll push from the session panel.",
                      {
                        number: pr.number,
                        url: pr.url ?? "",
                        checks: failed
                          .map((item) =>
                            item.url ? `${item.name} (${item.url})` : item.name,
                          )
                          .join(", "),
                      },
                    ),
                  )
                }
              >
                {t("Ask Octos to fix the failing checks")}
              </button>
            </div>
          ) : null}
        </div>
      ) : status && writable && status.tokenConfigured ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void remote.createPr({ title: title.trim(), body, draft });
          }}
        >
          <label className={styles.field}>
            <span>{t("Pull request title")}</span>
            <input
              type="text"
              required
              value={title}
              disabled={locked}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span>{t("Description (optional)")}</span>
            <textarea
              rows={3}
              value={body}
              disabled={locked}
              onChange={(event) => setBody(event.target.value)}
            />
          </label>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={draft}
              disabled={locked}
              onChange={(event) => setDraft(event.target.checked)}
            />
            <span>{t("Open as draft")}</span>
          </label>
          <div className={styles.actions}>
            <button
              type="submit"
              className={styles.primaryButton}
              disabled={locked || !title.trim()}
            >
              {busy === "create" ? t("Opening…") : t("Open pull request")}
            </button>
          </div>
        </form>
      ) : null}
      {errorText ? (
        <p className={styles.error} role="alert">
          {errorText}
        </p>
      ) : null}
    </section>
  );
}
