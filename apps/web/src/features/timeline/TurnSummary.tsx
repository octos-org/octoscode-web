import type { DiffPreviewFile } from "@octos-org/octospace-client/protocol";
import { diffKind } from "../review/diff-presentation.ts";
import { outputFileKey } from "./session-file-read.ts";
import type { TurnReceiptSource } from "./turn-receipt-source.ts";
import { useState, type ReactNode } from "react";
import type { RecoveryPrompt, TimelineEntry } from "./entry-model.ts";
import { failedTurnAction, turnFailureReason } from "./turn-recovery.ts";
import { kvCacheBadgeStats, summarizeTurn } from "./turn-summary.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./TurnSummary.module.css";
import { FailureDetails } from "../error/ErrorNotice.tsx";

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
  latest = false,
  transcript,
  changes,
  source,
  workspaceRoot = "",
}: {
  turnId: string;
  terminal: TimelineEntry;
  onContinue?: ((prompt: RecoveryPrompt) => void) | undefined;
  latest?: boolean;
  entries: readonly TimelineEntry[];
  /** The visible transcript, for what came after this turn's input. */
  transcript?: readonly TimelineEntry[] | undefined;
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
  const kv = kvCacheBadgeStats(summary.usage);
  const kvTitle = kv
    ? [
        kv.boundaryId ? t("Anchor {id}", { id: kv.boundaryId }) : null,
        kv.anchorCount !== undefined
          ? t("{count} anchors", { count: kv.anchorCount })
          : null,
        kv.tokPerS !== undefined ? `${kv.tokPerS.toFixed(1)} tok/s` : null,
      ]
        .filter((part): part is string => Boolean(part))
        .join(" · ") || undefined
    : undefined;
  const recorded = summary.changedFiles.length + summary.unlistedChanges;
  const failed = terminal.status === "error";
  const outcome =
    terminal.latestTurnOutcome === "completed"
      ? "complete"
      : failed
        ? "failed"
        : "ended";

  const reason = turnFailureReason(terminal);
  const recovery =
    onContinue && reason
      ? failedTurnAction(terminal, transcript ?? entries, latest, t)
      : null;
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
                  ? recorded === 1
                    ? "1 file recorded; other changes not counted"
                    : "{count} files recorded; other changes not counted"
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
          {kv ? (
            <span className={styles.kvBadge} title={kvTitle}>
              {kv.hitPercent !== null
                ? t("KV hit {percent}% · {tokens}", {
                    percent: kv.hitPercent,
                    tokens: kv.compactTokens,
                  })
                : t("KV cache {tokens}", { tokens: kv.compactTokens })}
            </span>
          ) : null}
          {summary.retriedSteps ? (
            <span className={styles.retried}>
              {t(
                summary.retriedSteps === 1
                  ? "1 failed step repeated successfully"
                  : "{count} failed steps repeated successfully",
                {
                  count: summary.retriedSteps,
                },
              )}
            </span>
          ) : null}
          {summary.failedSteps ? (
            <span className={styles.failure}>
              {t(
                summary.failedSteps === 1
                  ? "1 step failed"
                  : "{count} steps failed",
                { count: summary.failedSteps },
              )}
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
            {t("{input} tokens in · {output} tokens out", {
              input: summary.usage.input,
              output: summary.usage.output,
            })}
            {kv
              ? ` · ${
                  kv.hitPercent !== null
                    ? t("KV hit {percent}% · {tokens}", {
                        percent: kv.hitPercent,
                        tokens: kv.compactTokens,
                      })
                    : t("KV cache {tokens}", { tokens: kv.compactTokens })
                }${kvTitle ? ` (${kvTitle})` : ""}`
              : ""}
          </p>
        ) : null}
        {undo?.({ turnId, changed: recorded > 0 || summary.changesUnknown })}
      </details>
      {outcome !== "complete" ? (
        <>
          <p className={failed ? styles.error : styles.meta}>
            {t(reason ?? "This turn was stopped before it completed.")}
          </p>
          {terminalDetail || terminal.terminalErrorCode ? (
            <FailureDetails
              facts={{
                message: terminalDetail,
                ...(terminal.terminalErrorCode
                  ? { code: terminal.terminalErrorCode }
                  : {}),
                turnId,
              }}
            />
          ) : null}
        </>
      ) : null}
      {onContinue && recovery ? (
        <>
          {recovery.detail && (
            <p className={styles.meta}>{t(recovery.detail)}</p>
          )}
          <button
            type="button"
            className="button button-sm"
            onClick={() => onContinue(recovery.prompt)}
          >
            {t(recovery.label)}
          </button>
        </>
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
