import {
  AdminRequestError,
  type AdminCommands,
} from "@octos-org/octoscode-client/admin";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { adminNext, useAdminRead } from "./admin-access.ts";
import styles from "./Admin.module.css";

const STATES: Readonly<Record<string, string>> = {
  queued: "Queued",
  running: "Running",
  verifying: "Verifying",
  ready: "Ready",
  failed: "Failed",
  cancelled: "Cancelled",
};

const DIAGNOSTICS = {
  "terminal-failure": "Validator denied the result or the child task failed.",
  "retryable-failure": "The child task reported a retryable failure.",
  orphaned: "The child session is orphaned.",
  stale: "The task stopped reporting updates.",
  "missing-artifact": "The task finished but reported no artifact.",
} as const;

export function AdminOperatorTasks({
  commands,
  endpoint,
}: {
  commands: AdminCommands;
  endpoint: string;
}) {
  const t = useUiText();
  const [snapshot, reload] = useAdminRead((signal) =>
    commands.operatorTasks(signal),
  );
  const lacksRoute =
    snapshot.status === "failed" &&
    snapshot.error instanceof AdminRequestError &&
    (snapshot.error.status === 404 || snapshot.error.status === 405);
  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <h2>{t("Background tasks")}</h2>
        <button type="button" onClick={reload}>
          {t("Refresh")}
        </button>
      </div>
      {snapshot.status === "failed" ? (
        <ErrorNotice
          title={t("Couldn’t read background tasks")}
          error={snapshot.error}
          next={
            lacksRoute
              ? t(
                  "This server may still offer the previous task diagnostics page.",
                )
              : adminNext(snapshot.error, t)
          }
          actions={
            lacksRoute ? (
              <a
                href={new URL("/admin/harness", new URL(endpoint).origin).href}
                target="_blank"
                rel="noreferrer"
              >
                {t("Open previous task diagnostics")}
              </a>
            ) : null
          }
        />
      ) : snapshot.status === "loading" ? (
        <p role="status" className={styles.muted}>
          {t("Loading…")}
        </p>
      ) : (
        <>
          {snapshot.value.partial ? (
            <p role="status" className={styles.warning}>
              {t("Some gateways did not report their tasks.")}
            </p>
          ) : null}
          {snapshot.value.tasks.length ? (
            <ul className={styles.rows} aria-label={t("Background tasks")}>
              {snapshot.value.tasks.map((task) => {
                const reason =
                  task.error ||
                  (task.diagnostic ? t(DIAGNOSTICS[task.diagnostic]) : null);
                return (
                  <li
                    key={JSON.stringify([
                      task.profileId,
                      task.sessionId,
                      task.taskId,
                    ])}
                    className={styles.row}
                  >
                    <div className={styles.rowMain}>
                      <strong>{task.tool || task.taskId}</strong>
                      <code>{task.taskId}</code>
                      <span className={styles.muted}>
                        {task.sessionId
                          ? `${task.profileId} / ${task.sessionId}`
                          : task.profileId}
                      </span>
                    </div>
                    <span className={styles.badge}>
                      {Object.hasOwn(STATES, task.state)
                        ? t(STATES[task.state]!)
                        : task.state}
                    </span>
                    {reason ? (
                      <p className={styles.taskError}>{reason}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={styles.muted}>{t("No background tasks reported.")}</p>
          )}
        </>
      )}
    </div>
  );
}
