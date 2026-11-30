import { useRef, useState } from "react";
import { downloadText } from "../../shared/download-text.ts";
import { FailureDetails } from "../error/ErrorNotice.tsx";
import {
  failureFacts,
  rowErrorFacts,
  rowErrorText,
  type RowError,
} from "../error/failure.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import { DeleteSessionsDialog } from "./SessionActions.tsx";
import styles from "./SessionBulkBar.module.css";

/** A picked sidebar row. Busy rows (running, or waiting for you) are never archived or deleted. */
export interface BulkRow {
  id: string;
  title: string;
  workspace: string;
  busy: boolean;
}

/**
 * N77: what the shell can do to many sessions. Core has no batch call, so
 * each runs one session at a time and reports each one; nothing pretends the
 * batch was one transaction.
 */
export interface SessionBulkActions {
  /** Deletes one session; resolves to its error, or null once deleted. */
  remove?: ((id: string) => Promise<RowError | null>) | undefined;
  /** Hides the rows in this browser; resolves to an error, or null. */
  archive?: ((rows: readonly BulkRow[]) => string | null) | undefined;
  /** One conversation as Export conversation writes it; "" when empty. */
  exportMarkdown?: ((id: string, title: string) => Promise<string>) | undefined;
  /** A batch ended: the session lists are read again once. */
  finished?: (() => void) | undefined;
}

type Kind = "archive" | "delete" | "export";

interface Job {
  kind: Kind;
  total: number;
  done: number;
  current: string | null;
  succeeded: number;
  failed: { row: BulkRow; error: RowError }[];
  skipped: BulkRow[];
  notStarted: number;
  file: string | null;
  finished: boolean;
}

export function SessionBulkBar({
  picked,
  resultCount,
  actions,
  onSelectAll,
  onClear,
  onDone,
  onUnpick,
}: {
  picked: readonly BulkRow[];
  resultCount: number;
  actions: SessionBulkActions;
  onSelectAll: () => void;
  onClear: () => void;
  onDone: () => void;
  onUnpick: (ids: readonly string[]) => void;
}) {
  const t = useUiText();
  const [job, setJob] = useState<Job | null>(null);
  const [confirming, setConfirming] = useState(false);
  const stopRef = useRef(false);
  const running = Boolean(job && !job.finished);
  const count = picked.length;
  const idle = picked.filter((row) => !row.busy);

  const run = async (kind: Kind, rows: readonly BulkRow[]) => {
    const eligible = kind === "export" ? rows : rows.filter((row) => !row.busy);
    const skipped = kind === "export" ? [] : rows.filter((row) => row.busy);
    const report: Job = {
      kind,
      total: eligible.length,
      done: 0,
      current: null,
      succeeded: 0,
      failed: [],
      skipped,
      notStarted: 0,
      file: null,
      finished: false,
    };
    stopRef.current = false;
    setJob(report);
    const succeeded: string[] = [];
    const parts: string[] = [];
    if (kind === "archive") {
      const error = eligible.length ? actions.archive!(eligible) : null;
      if (error) report.failed = eligible.map((row) => ({ row, error }));
      else succeeded.push(...eligible.map((row) => row.id));
    } else {
      for (const [index, row] of eligible.entries()) {
        if (stopRef.current) {
          report.notStarted = eligible.length - index;
          break;
        }
        setJob({ ...report, done: index, current: row.title });
        try {
          if (kind === "delete") {
            const error = await actions.remove!(row.id);
            if (error) report.failed.push({ row, error });
            else succeeded.push(row.id);
          } else {
            const markdown = await actions.exportMarkdown!(row.id, row.title);
            if (!markdown)
              report.failed.push({
                row,
                error: t("There are no messages or delivered files to export."),
              });
            else {
              parts.push(markdown);
              succeeded.push(row.id);
            }
          }
        } catch (reason) {
          report.failed.push({
            row,
            error: {
              message:
                kind === "delete"
                  ? t("The server did not delete this session. Try again.")
                  : t("This conversation could not be read for export."),
              failure: failureFacts(reason),
            },
          });
        }
      }
    }
    if (parts.length) {
      report.file =
        parts.length === 1
          ? "octos-conversation.md"
          : `octos-${parts.length}-conversations.md`;
      downloadText(
        parts.join("\n---\n\n"),
        report.file,
        "text/markdown;charset=utf-8",
      );
    }
    if (kind !== "export") onUnpick(succeeded);
    setJob({
      ...report,
      done: report.total - report.notStarted,
      current: null,
      succeeded: succeeded.length,
      finished: true,
    });
    if (kind === "delete" && succeeded.length) actions.finished?.();
  };

  const progress = ({ kind, done, total }: Job) => {
    const values = { done: done + 1, total };
    return kind === "archive"
      ? t("Archiving {done} of {total}", values)
      : kind === "delete"
        ? t("Deleting {done} of {total}", values)
        : t("Exporting {done} of {total}", values);
  };

  return (
    <section className={styles.bar} aria-label={t("Selected sessions")}>
      <div className={styles.row}>
        <strong className={styles.count} aria-live="polite">
          {t("{count} selected", { count })}
        </strong>
        <button
          type="button"
          className={styles.link}
          disabled={running || resultCount === 0}
          onClick={onSelectAll}
        >
          {t("Select all {count}", { count: resultCount })}
        </button>
        <button
          type="button"
          className={styles.link}
          disabled={running || count === 0}
          onClick={onClear}
        >
          {t("Clear")}
        </button>
        <button
          type="button"
          className={styles.done}
          aria-label={t("Done selecting")}
          title={t("Done selecting")}
          disabled={running}
          onClick={onDone}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              d="M6 6l12 12M18 6 6 18"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
      <div className={styles.row}>
        {actions.archive ? (
          <button
            type="button"
            className="button button-sm"
            disabled={running || idle.length === 0}
            onClick={() => void run("archive", picked)}
          >
            {t("Archive")}
          </button>
        ) : null}
        {actions.exportMarkdown ? (
          <button
            type="button"
            className="button button-sm"
            disabled={running || count === 0}
            onClick={() => void run("export", picked)}
          >
            {t("Export")}
          </button>
        ) : null}
        {actions.remove ? (
          <button
            type="button"
            className="button button-sm"
            disabled={running || idle.length === 0}
            onClick={() => setConfirming(true)}
          >
            {t("Delete…")}
          </button>
        ) : null}
      </div>
      {count > idle.length && !job ? (
        <p className={styles.note}>
          {t(
            "Running sessions and those waiting for you are not archived or deleted.",
          )}
        </p>
      ) : null}
      {job ? (
        <div className={styles.report} role="status">
          {!job.finished ? (
            <>
              <p>
                {progress(job)}
                {job.current ? `: ${job.current}` : null}
              </p>
              {job.kind !== "archive" ? (
                <button
                  type="button"
                  className={styles.link}
                  onClick={() => (stopRef.current = true)}
                >
                  {t("Stop after this one")}
                </button>
              ) : null}
            </>
          ) : (
            <>
              <p>
                {job.kind === "archive"
                  ? t("Archived {count} of {total}.", {
                      count: job.succeeded,
                      total: job.total,
                    })
                  : job.kind === "delete"
                    ? t("Deleted {count} of {total}.", {
                        count: job.succeeded,
                        total: job.total,
                      })
                    : job.file
                      ? t("Exported {count} of {total} to {file}.", {
                          count: job.succeeded,
                          total: job.total,
                          file: job.file,
                        })
                      : t("Exported {count} of {total}.", {
                          count: job.succeeded,
                          total: job.total,
                        })}
              </p>
              {job.notStarted ? (
                <p>
                  {t("Stopped; {count} not started.", {
                    count: job.notStarted,
                  })}
                </p>
              ) : null}
              {job.skipped.length ? (
                <>
                  <p>
                    {t("Skipped {count}: running or waiting for you.", {
                      count: job.skipped.length,
                    })}
                  </p>
                  <ul>
                    {job.skipped.map((row) => (
                      <li key={row.id}>{row.title}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {job.failed.length ? (
                <>
                  <p>{t("Failed {count}:", { count: job.failed.length })}</p>
                  <ul>
                    {job.failed.map(({ row, error }) => (
                      <li key={row.id}>
                        {row.title}: {rowErrorText(error)}
                        {rowErrorFacts(error) ? (
                          <FailureDetails facts={rowErrorFacts(error)!} />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              <div className={styles.row}>
                {job.failed.length ? (
                  <button
                    type="button"
                    className="button button-sm"
                    onClick={() =>
                      void run(
                        job.kind,
                        job.failed.map(({ row }) => row),
                      )
                    }
                  >
                    {t("Retry failed")}
                  </button>
                ) : null}
                <button
                  type="button"
                  className={styles.link}
                  onClick={() => setJob(null)}
                >
                  {t("Dismiss")}
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}
      {confirming ? (
        <DeleteSessionsDialog
          rows={idle}
          skipped={count - idle.length}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void run("delete", picked);
          }}
        />
      ) : null}
    </section>
  );
}
