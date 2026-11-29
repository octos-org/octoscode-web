import type { DiffPreviewFile } from "@octos-org/octoscode-client/protocol";
import { diffKind } from "../review/diff-presentation.ts";
import { outputFileKey } from "./session-file-read.ts";
import type { TurnReceiptSource } from "./turn-receipt-source.ts";
import { useState, type ReactNode } from "react";
import type { TimelineEntry } from "./entry-model.ts";
import { summarizeTurn } from "./turn-summary.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./TurnSummary.module.css";

type ReadTurnPreview = (id: string) => Promise<DiffPreviewFile[]>;

/**
 * The close of a turn. A turn that completed reads as done: steps that failed
 * and were retried say so quietly, steps that stayed failed are named in red,
 * and only a turn that itself failed is drawn as a warning.
 */
export function TurnSummary({
  turnId,
  terminal,
  entries,
  undo,
  onContinue,
  changes,
  source,
  workspaceRoot = "",
}: {
  turnId: string;
  terminal: TimelineEntry;
  onContinue?: ((prompt: string) => void) | undefined;
  entries: readonly TimelineEntry[];
  /** Undo / redo for this turn, given whether it changed or may have changed files. */
  undo?:
    ((turn: { turnId: string; changed: boolean }) => ReactNode) | undefined;
  changes?: ReadonlyMap<string, string | null> | undefined;
  source?: TurnReceiptSource;
  /** Lets a file named by relative and absolute path count once. */
  workspaceRoot?: string | undefined;
}) {
  const t = useUiText();
  const [detailSeconds, setDetailSeconds] = useState<number | undefined>();
  const previews = new Map(
    Array.from(changes ?? [], ([path, id]) => [
      outputFileKey(path, workspaceRoot),
      id,
    ]),
  );
  const summary = summarizeTurn(
    entries,
    turnId,
    workspaceRoot,
    previews,
    terminal,
  );
  const seconds = summary.seconds ?? detailSeconds;
  const recorded = summary.changedFiles.length + summary.unlistedChanges;
  const failed = terminal.status === "error";
  const outcome =
    terminal.latestTurnOutcome === "completed"
      ? "complete"
      : failed
        ? "failed"
        : "ended";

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
      <details
        className={styles.receipt}
        onToggle={(event) => {
          if (
            event.target === event.currentTarget &&
            event.currentTarget.open &&
            seconds === undefined &&
            source?.seconds
          )
            void source
              .seconds(turnId)
              .then(setDetailSeconds, () => setDetailSeconds(undefined));
        }}
      >
        <summary>
          <strong>{t(terminal.title)}</strong>
          {recorded > 0 ? (
            <span>
              {t(
                summary.changesUnknown
                  ? "{count} files recorded; other changes not counted"
                  : recorded === 1
                    ? "1 file changed"
                    : "{count} files changed",
                { count: recorded },
              )}
            </span>
          ) : null}
          {summary.outputFiles.length ? (
            <span>
              {t(
                summary.outputFiles.length === 1
                  ? "1 file delivered"
                  : "{count} files delivered",
                {
                  count: summary.outputFiles.length,
                },
              )}
            </span>
          ) : null}
          {seconds !== undefined ? (
            <span>{t("Duration {seconds}s", { seconds })}</span>
          ) : null}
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
        </summary>
        {summary.changedFiles.length ? (
          <ul aria-label={t("Changed files")} className={styles.files}>
            {summary.changedFiles.map((path) => {
              const previewId = previews.get(path);
              return (
                <li key={path}>
                  {previewId && source?.preview ? (
                    <RecordedDiff
                      key={previewId}
                      path={path}
                      previewId={previewId}
                      workspaceRoot={workspaceRoot}
                      readPreview={source.preview}
                    />
                  ) : (
                    path
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
        {summary.outputFiles.length ? (
          <p className={styles.outputs}>
            {t("Output files: {files}", {
              files: summary.outputFiles.join(", "),
            })}
          </p>
        ) : null}
        {summary.usage ? (
          <p className={styles.meta}>
            {t("{input} tokens in · {output} tokens out", summary.usage)}
          </p>
        ) : null}
        {undo?.({ turnId, changed: recorded > 0 || summary.changesUnknown })}
      </details>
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
    </section>
  );
}

// Only the snapshot named by this mutation may be opened, even when a later
// turn changed the same path. Nothing is fetched until the reader asks.
function RecordedDiff({
  path,
  previewId,
  workspaceRoot,
  readPreview,
}: {
  path: string;
  previewId: string;
  workspaceRoot: string;
  readPreview: ReadTurnPreview;
}) {
  const t = useUiText();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<
    DiffPreviewFile | null | "failed" | undefined
  >();
  return (
    <div>
      <button
        type="button"
        className={styles.fileButton}
        aria-expanded={open}
        aria-label={t("View diff for {file}", { file: path })}
        onClick={() => {
          setOpen(!open);
          if (!open && (result === undefined || result === "failed")) {
            setResult(undefined);
            void readPreview(previewId).then(
              (files) =>
                setResult(
                  files.find(
                    (file) => outputFileKey(file.path, workspaceRoot) === path,
                  ) ?? null,
                ),
              () => setResult("failed"),
            );
          }
        }}
      >
        {path}
      </button>
      {open &&
        (result !== "failed" && result?.hunks.length ? (
          <pre className={styles.diff}>
            {result.hunks
              .map((hunk) =>
                [
                  hunk.header,
                  ...hunk.lines.map((line) => {
                    const kind = diffKind(line.kind);
                    const prefix =
                      kind === "added" ? "+" : kind === "removed" ? "−" : " ";
                    return prefix + line.content;
                  }),
                ].join("\n"),
              )
              .join("\n")}
          </pre>
        ) : (
          <p className={styles.meta} role="status">
            {t(
              result === undefined
                ? "Loading the server snapshot…"
                : result === "failed"
                  ? "Preview unavailable"
                  : "Line-level diff unavailable for this mutation.",
            )}
          </p>
        ))}
    </div>
  );
}
