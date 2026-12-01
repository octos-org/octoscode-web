import { useEffect, useRef, useState } from "react";
import {
  CRON_MANAGEMENT,
  CRON_RUN_NOW,
  CRON_RUNS,
  CRON_UPDATE,
  type CronRun,
  type CronJob,
} from "@octos-org/octoscode-client/cron";
import {
  supportsFeature,
  supportsMethod,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import { errorMessage } from "../../shared/errors.ts";
import { randomUUID } from "../../shared/uuid.ts";
import { ScheduledJobEditor } from "./ScheduledJobEditor.tsx";
import { formatDateTime, isFolderSchedule } from "./schedule-form.ts";
import styles from "./ScheduledTasksPage.module.css";

const statusText = {
  queued: "Queued",
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
  interrupted: "Interrupted",
  unknown: "Unknown",
};
interface Props {
  client: OctosUiClient;
  capabilities: UiProtocolCapabilities;
  sessionId: string;
  job: CronJob;
  blocked: boolean;
  allowFolder: boolean;
  onUpdated: (job: CronJob) => void;
  onOpenTurn: (id: string) => void;
}
export function ScheduledJobManagement({
  client,
  capabilities,
  sessionId,
  job,
  blocked,
  allowFolder,
  onUpdated,
  onOpenTurn,
}: Props) {
  const t = useUiText();
  const feature = supportsFeature(capabilities, CRON_MANAGEMENT);
  const canRead = feature && supportsMethod(capabilities, CRON_RUNS);
  const canEdit =
    feature &&
    supportsMethod(capabilities, CRON_UPDATE) &&
    Boolean(job.revision);
  const canRun =
    feature &&
    supportsMethod(capabilities, CRON_RUN_NOW) &&
    !isFolderSchedule(job.schedule);
  const [editing, setEditing] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const admission = useRef<string | null>(null);
  const [query, setQuery] = useState<{ cursor?: string; version: number }>({
    version: 0,
  });
  const [history, setHistory] = useState<{
    runs: CronRun[];
    cursor: string | null;
  } | null>(null);
  const [readError, setReadError] = useState("");
  useEffect(() => {
    if (!canRead) return;
    let active = true;
    setReadError("");
    setHistory(null);
    void client
      .cronCommands(capabilities)
      .then((cmd) => cmd.runs(sessionId, job.id, query.cursor))
      .then(
        (page) => {
          if (active) setHistory(page);
        },
        (reason) => {
          if (active) setReadError(errorMessage(reason));
        },
      );
    return () => {
      active = false;
    };
  }, [client, capabilities, sessionId, job.id, canRead, query]);
  async function runNow() {
    if (!canRun || blocked || !job.enabled || sending) return;
    setSending(true);
    setError("");
    setNotice("");
    try {
      const id = admission.current ?? randomUUID();
      admission.current = id;
      await (
        await client.cronCommands(capabilities)
      ).runNow(sessionId, job.id, id);
      admission.current = null;
      setNotice(t("Run accepted."));
      setQuery((q) => ({ version: q.version + 1 }));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSending(false);
    }
  }
  return (
    <>
      {(job.startsAt !== undefined || job.endsAt !== undefined) && (
        <dl className={styles.taskFacts}>
          {job.startsAt !== undefined && (
            <>
              <dt>{t("Starts at (local time)")}</dt>
              <dd>{formatDateTime(job.startsAt)}</dd>
            </>
          )}
          {job.endsAt !== undefined && (
            <>
              <dt>{t("Ends before (local time)")}</dt>
              <dd>{formatDateTime(job.endsAt)}</dd>
            </>
          )}
        </dl>
      )}
      <div className={styles.actions}>
        {canRun && (
          <button
            type="button"
            disabled={blocked || sending || !job.enabled || editing}
            onClick={() => void runNow()}
          >
            {sending
              ? t("Submitting…")
              : admission.current
                ? t("Retry run request")
                : t("Run now")}
          </button>
        )}
        {canEdit && !editing && (
          <button
            type="button"
            disabled={blocked || sending}
            onClick={() => {
              setNotice("");
              setEditing(true);
            }}
          >
            {t("Edit task")}
          </button>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {editing && canEdit && (
        <ScheduledJobEditor
          job={job}
          allowFolder={allowFolder}
          blocked={blocked}
          onSave={async (rev, patch) => {
            const updated = await (
              await client.cronCommands(capabilities)
            ).update(sessionId, job.id, rev, patch);
            onUpdated(updated);
            setNotice(t("Task updated."));
          }}
          onClose={() => setEditing(false)}
        />
      )}
      {canRead ? (
        <section className={styles.history} aria-label={t("Run history")}>
          <div className={styles.heading}>
            <h3>{t("Run history")}</h3>
            <button
              type="button"
              onClick={() => setQuery((q) => ({ version: q.version + 1 }))}
            >
              {query.cursor ? t("Newest runs") : t("Refresh")}
            </button>
          </div>
          {readError ? (
            <p role="alert" className={styles.error}>
              {readError}
            </p>
          ) : !history ? (
            <p role="status">{t("Waiting for the server…")}</p>
          ) : !history.runs.length ? (
            <p>{t("No recorded runs.")}</p>
          ) : (
            <ol>
              {history.runs.map((run) => (
                <li key={run.run_id}>
                  <strong>{t(statusText[run.status])}</strong> ·{" "}
                  {formatDateTime(run.at_ms)} ·{" "}
                  {run.trigger === "manual"
                    ? t("Manual run")
                    : t("Scheduled run")}
                  {run.ended_at_ms !== undefined && (
                    <p>
                      {t("Finished at {time}", {
                        time: formatDateTime(run.ended_at_ms),
                      })}
                    </p>
                  )}
                  {run.error && <p className={styles.reason}>{run.error}</p>}
                  <p>
                    {t("Run cost: {amount}", {
                      amount:
                        run.cost_usd === undefined
                          ? t("Unknown")
                          : new Intl.NumberFormat(undefined, {
                              style: "currency",
                              currency: "USD",
                              maximumSignificantDigits: 8,
                            }).format(run.cost_usd),
                    })}
                  </p>
                  <p>
                    {t("Run files: {files}", {
                      files: run.artifacts
                        ? run.artifacts.join(", ") || t("None")
                        : t("Unknown"),
                    })}
                  </p>
                  {run.turn_id && job.originSessionId && (
                    <div className={styles.actions}>
                      <button
                        type="button"
                        onClick={() => onOpenTurn(run.turn_id!)}
                      >
                        {t("View result")}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          {history?.cursor && (
            <div className={styles.actions}>
              <button
                type="button"
                onClick={() =>
                  setQuery({ cursor: history.cursor!, version: query.version })
                }
              >
                {t("Older runs")}
              </button>
            </div>
          )}
        </section>
      ) : (
        <p className={styles.hint}>
          {t("This server only reports the latest run for this task.")}
        </p>
      )}
    </>
  );
}
