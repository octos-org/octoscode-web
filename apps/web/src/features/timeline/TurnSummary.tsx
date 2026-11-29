import type { ReactNode } from "react";
import type { TimelineEntry } from "./entry-model.ts";
import { summarizeTurn } from "./turn-summary.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./TurnSummary.module.css";

/**
 * The close of a turn. A turn that completed reads as done: steps that failed
 * and were retried say so quietly, steps that stayed failed are named in red,
 * and only a turn that itself failed is drawn as a warning.
 */
export function TurnSummary({
  turnId,
  entries,
  undo,
  onContinue,
  quiet = false,
  workspaceRoot = "",
}: {
  turnId: string;
  onContinue?: ((prompt: string) => void) | undefined;
  entries: readonly TimelineEntry[];
  /** Undo / redo for this turn, given whether it changed or may have changed files. */
  undo?:
    ((turn: { turnId: string; changed: boolean }) => ReactNode) | undefined;
  /** A chat: a completed turn needs no card; one that failed or stopped does. */
  quiet?: boolean | undefined;
  /** Lets a file named by relative and absolute path count once. */
  workspaceRoot?: string | undefined;
}) {
  const t = useUiText();
  const terminal = entries.find((entry) => entry.id === `terminal:${turnId}`);
  if (!terminal) return null;
  const summary = summarizeTurn(entries, turnId, workspaceRoot);
  const recorded = summary.changedFiles.length + summary.unlistedChanges;
  const failed = terminal.status === "error";
  const outcome =
    terminal.latestTurnOutcome === "completed"
      ? "complete"
      : failed
        ? "failed"
        : "ended";
  if (quiet && outcome === "complete") return null;
  const restarted = terminal.terminalErrorCode === "orphaned_by_restart";
  const limited =
    terminal.terminalErrorCode === "rate_limited" ||
    terminal.latestTurnOutcome === "rate_limited";
  const terminalSummary = t(
    restarted
      ? "The server restarted before this response finished."
      : limited
        ? "The model provider is busy. You can continue this task when capacity returns."
        : terminal.latestTurnOutcome === "interrupted"
          ? "This turn was stopped before it completed."
          : "This turn failed before it completed.",
  );
  const terminalDetail =
    terminal.body !== "This turn was stopped before it completed." &&
    terminal.body !== "This turn failed before it completed."
      ? terminal.body
      : "";
  return (
    <section
      className={`${styles.summary}${failed ? ` ${styles.warning}` : ""}`}
      aria-label={t("Turn summary")}
      data-outcome={outcome}
      data-failed-steps={summary.failedSteps}
      data-retried-steps={summary.retriedSteps}
    >
      <div className={styles.heading}>
        <strong>{t(terminal.title)}</strong>
        {failed ? (
          summary.failedSteps + summary.retriedSteps ? (
            <span className={styles.failure}>
              {t("⚠ {count} steps failed", {
                count: summary.failedSteps + summary.retriedSteps,
              })}
            </span>
          ) : null
        ) : (
          <>
            {summary.retriedSteps ? (
              <span className={styles.retried}>
                {t("Retried automatically {count} times", {
                  count: summary.retriedSteps,
                })}
              </span>
            ) : null}
            {summary.failedSteps ? (
              <span className={styles.failure}>
                {t("{count} steps failed", { count: summary.failedSteps })}
              </span>
            ) : null}
          </>
        )}
      </div>
      <p className={styles.meta}>
        {[
          summary.seconds
            ? t("Duration {seconds}s", { seconds: summary.seconds })
            : null,
          !summary.changesUnknown
            ? t("{count} files changed", { count: recorded })
            : recorded
              ? t("{count} files recorded; other changes not counted", {
                  count: recorded,
                })
              : t("Changes not counted"),
          summary.usage
            ? t("{input} tokens in · {output} tokens out", {
                input: summary.usage.input,
                output: summary.usage.output,
              })
            : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {/* T-0687 (R8-F03): "output files" means delivered/produced files; when
          the turn only MODIFIED files the count line above already says so —
          printing "No output files" next to file cards contradicts it. */}
      {summary.outputFiles.length ? (
        <p className={styles.outputs}>
          {t("Output files: {files}", {
            files: summary.outputFiles.join(", "),
          })}
        </p>
      ) : recorded === 0 && !summary.changesUnknown ? (
        <p className={styles.outputs}>{t("No output files")}</p>
      ) : null}
      {terminal.latestTurnOutcome !== "completed" && terminal.body ? (
        <>
          <p className={failed ? styles.error : styles.meta}>
            {terminalSummary}
          </p>
          {terminalDetail ? (
            <details>
              <summary>{t("Technical details")}</summary>
              <p className={failed ? styles.error : styles.meta}>
                {terminalDetail}
              </p>
            </details>
          ) : null}
        </>
      ) : null}
      {onContinue && (failed || limited) ? (
        <button
          type="button"
          className="button button-sm"
          onClick={() => {
            // A restarted Core replays partial text in the UI, but its model history
            // may contain only the user's message. Include the visible reply tail.
            const partial =
              restarted &&
              entries
                .findLast(
                  (entry) =>
                    entry.turnId === turnId &&
                    entry.kind === "assistant" &&
                    entry.body.trim(),
                )
                ?.body.trim();
            const request = t(
              "Continue the last request from the work already completed in this conversation.",
            );
            onContinue(
              partial
                ? request +
                    "\n\n" +
                    t("End of the partial reply:") +
                    "\n" +
                    Array.from(partial).slice(-4000).join("")
                : request,
            );
          }}
        >
          {t("Continue this task")}
        </button>
      ) : null}
      {undo?.({ turnId, changed: recorded > 0 || summary.changesUnknown })}
    </section>
  );
}
