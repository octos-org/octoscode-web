import { useEffect, useState } from "react";
import type { DoctorReport } from "@octos-org/octoscode-client/doctor";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./Admin.module.css";

const STATUS = {
  pass: { label: "Pass", className: styles.good },
  warn: { label: "Warning", className: styles.warning },
  fail: { label: "Failed", className: styles.warning },
} as const;

/** `octos doctor` run by the server: checks by category, each with its fix. */
export function ServerDoctor({
  client,
}: {
  client: { runDoctor(): Promise<DoctorReport> };
}) {
  const t = useUiText();
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<
    | { status: "running" }
    | { status: "ready"; report: DoctorReport }
    | { status: "failed"; error: unknown }
  >({ status: "running" });
  useEffect(() => {
    let live = true;
    setState({ status: "running" });
    client.runDoctor().then(
      (report) => live && setState({ status: "ready", report }),
      (error: unknown) => live && setState({ status: "failed", error }),
    );
    return () => {
      live = false;
    };
  }, [client, revision]);
  const categories = new Map<string, DoctorReport["checks"][number][]>();
  if (state.status === "ready")
    for (const check of state.report.checks) {
      const list = categories.get(check.category) ?? [];
      list.push(check);
      categories.set(check.category, list);
    }
  const count = (status: "pass" | "warn" | "fail") =>
    state.status === "ready"
      ? state.report.checks.filter((check) => check.status === status).length
      : 0;
  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <h2>{t("Server check")}</h2>
        <button
          type="button"
          disabled={state.status === "running"}
          onClick={() => setRevision((value) => value + 1)}
        >
          {state.status === "running" ? t("Checking…") : t("Check again")}
        </button>
      </div>
      <p className={styles.note}>
        {t(
          "The server checks its configuration, model providers and environment. A failed or warning item shows how to fix it.",
        )}
      </p>
      {state.status === "failed" ? (
        <ErrorNotice
          title={t("Couldn’t run the server check")}
          error={state.error}
          onRetry={() => setRevision((value) => value + 1)}
        />
      ) : state.status === "running" ? (
        <p className={styles.muted} role="status">
          {t("Checking the server. This can take up to two minutes.")}
        </p>
      ) : (
        <>
          <p role="status">
            {t("{pass} passed · {warn} warnings · {fail} failed", {
              pass: count("pass"),
              warn: count("warn"),
              fail: count("fail"),
            })}
          </p>
          {[...categories].map(([category, checks]) => (
            <section key={category} aria-label={category}>
              <h3>{category}</h3>
              <ul className={styles.rows}>
                {checks.map((check, index) => (
                  <li key={`${check.name}:${index}`} className={styles.row}>
                    <div className={styles.rowMain}>
                      <strong>
                        <span className={STATUS[check.status].className}>
                          {t(STATUS[check.status].label)}
                        </span>{" "}
                        · {check.name}
                      </strong>
                      {check.detail ? (
                        <span className={styles.muted}>{check.detail}</span>
                      ) : null}
                      {check.fix && check.status !== "pass" ? (
                        <pre>{check.fix}</pre>
                      ) : null}
                    </div>
                    {check.fix && check.status !== "pass" ? (
                      <div className={styles.rowActions}>
                        <button
                          type="button"
                          aria-label={t("Copy the fix for {name}", {
                            name: check.name,
                          })}
                          onClick={() =>
                            void navigator.clipboard.writeText(check.fix!)
                          }
                        >
                          {t("Copy")}
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
