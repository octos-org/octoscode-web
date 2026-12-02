import { useEffect, useState } from "react";
import type {
  AdminCommands,
  SystemMetrics,
} from "@octos-org/octoscode-client/admin";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { usePreferences } from "../preferences/preferences.tsx";
import { useUiText, type UiText } from "../preferences/ui-text.tsx";
import { formatAttachmentSize } from "../timeline/attachments.ts";
import { adminNext } from "./admin-access.ts";
import styles from "./Admin.module.css";

const EVERY_MS = 5_000;

/** The host Core runs on (former /admin/server): read every 5 s while shown. */
export function AdminMetrics({ commands }: { commands: AdminCommands }) {
  const t = useUiText();
  const { language } = usePreferences();
  const locale = language === "zh" ? "zh-CN" : "en-US";
  const [processes, setProcesses] = useState(false);
  const [live, setLive] = useState(true);
  const [state, setState] = useState<{
    metrics: SystemMetrics | null;
    at: Date | null;
    error: unknown;
    sampledBy: AdminCommands | null;
  }>({ metrics: null, at: null, error: null, sampledBy: null });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    let timer: number | undefined;
    const read = () => {
      if (document.visibilityState === "hidden") {
        if (live) timer = window.setTimeout(read, EVERY_MS);
        return;
      }
      commands.metrics(processes, request.signal).then(
        (metrics) => {
          if (request.signal.aborted) return;
          setState({
            metrics,
            at: new Date(),
            error: null,
            sampledBy: live ? commands : null,
          });
          if (live) timer = window.setTimeout(read, EVERY_MS);
        },
        (error: unknown) => {
          if (request.signal.aborted) return;
          // Keep the last numbers and say they are no longer current.
          setState((current) => ({ ...current, error }));
        },
      );
    };
    read();
    return () => {
      request.abort();
      window.clearTimeout(timer);
    };
  }, [commands, processes, live, revision]);
  const { metrics } = state;
  const cores = metrics?.cpu.cores ?? null;
  const current = live && state.sampledBy === commands && state.error === null;
  const size = formatAttachmentSize;
  const percent = (used: number, total: number) =>
    total > 0 ? Math.round((used / total) * 100) : 0;
  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <h2>{t("Server metrics")}</h2>
        <button
          type="button"
          onClick={() => {
            if (live) setState((sample) => ({ ...sample, sampledBy: null }));
            setLive(!live);
          }}
        >
          {live ? t("Pause") : t("Resume")}
        </button>
      </div>
      <p className={styles.note} role="status">
        {state.at
          ? t("Updated {time}", {
              time: state.at.toLocaleTimeString(locale),
            }) +
            " · " +
            (current ? t("every 5 seconds") : t("paused"))
          : t("Loading…")}
      </p>
      {state.error ? (
        <ErrorNotice
          title={
            metrics
              ? t("These numbers are no longer current")
              : t("Couldn’t read the server metrics")
          }
          next={adminNext(state.error, t)}
          error={state.error}
          onRetry={() => setRevision((value) => value + 1)}
        />
      ) : null}
      {metrics ? (
        <>
          <dl className={styles.metrics}>
            <Gauge
              label={t("CPU")}
              value={Math.round(metrics.cpu.usagePercent)}
              detail={
                cores === null
                  ? metrics.cpu.brand
                  : t("{cores} logical cores · {brand}", {
                      cores,
                      brand: metrics.cpu.brand,
                    })
              }
            />
            <Gauge
              label={t("RAM")}
              value={percent(metrics.memory.used, metrics.memory.total)}
              detail={t("{used} of {total}", {
                used: size(metrics.memory.used),
                total: size(metrics.memory.total),
              })}
            />
            {metrics.swap.total > 0 ? (
              <Gauge
                label={t("Swap")}
                value={percent(metrics.swap.used, metrics.swap.total)}
                detail={t("{used} of {total}", {
                  used: size(metrics.swap.used),
                  total: size(metrics.swap.total),
                })}
              />
            ) : null}
            <div>
              <dt>{t("Host")}</dt>
              <dd>
                <strong>{metrics.platform.hostname}</strong>
                <span className={styles.muted}>
                  {[metrics.platform.os, metrics.platform.osVersion]
                    .filter(Boolean)
                    .join(" ")}{" "}
                  ·{" "}
                  {t("up {time}", {
                    time: uptime(metrics.platform.uptimeSeconds, t),
                  })}
                </span>
              </dd>
            </div>
          </dl>
          <section data-settings-group="">
            <h2>{t("Disks")}</h2>
            <ul className={styles.rows} aria-label={t("Disks")}>
              {/* Container overlays and other pseudo mounts report no size. */}
              {metrics.disks
                .filter((disk) => disk.total > 0)
                .map((disk) => (
                  <li key={disk.mountPoint} className={styles.row}>
                    <div className={styles.rowMain}>
                      <strong>{disk.mountPoint}</strong>
                      <span className={styles.muted}>
                        {t("{used} of {total} used", {
                          used: size(disk.used),
                          total: size(disk.total),
                        })}{" "}
                        · {disk.name} {disk.fileSystem}
                      </span>
                    </div>
                    <meter
                      min={0}
                      max={100}
                      high={90}
                      value={percent(disk.used, disk.total)}
                      aria-label={t("{mount}: {value}% used", {
                        mount: disk.mountPoint,
                        value: percent(disk.used, disk.total),
                      })}
                    />
                  </li>
                ))}
            </ul>
          </section>
          <section data-settings-group="">
            <label className={styles.inline}>
              <input
                type="checkbox"
                checked={processes}
                onChange={(event) => setProcesses(event.target.checked)}
              />
              {t("Show the busiest processes")}
            </label>
            {processes ? (
              <p className={styles.note}>
                {t("100% process CPU means one fully used logical core.")}
              </p>
            ) : null}
            {processes && metrics.processes.length ? (
              <table className={styles.table}>
                <caption className="sr-only">
                  {t("Busiest processes by CPU")}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{t("Process")}</th>
                    <th scope="col">{t("PID")}</th>
                    <th scope="col">{t("CPU")}</th>
                    <th scope="col">{t("RAM")}</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Core sends its ten busiest by CPU, busiest first. */}
                  {metrics.processes.map((process) => (
                    <tr key={process.pid}>
                      <td>{process.name}</td>
                      <td>{process.pid}</td>
                      <td>
                        {process.cpuPercent.toFixed(1)}%
                        {cores !== null && (
                          <div className={styles.muted}>
                            {t("{cores} cores used", {
                              cores: (process.cpuPercent / 100).toFixed(2),
                            })}
                            <br />
                            {t("{percent}% of host CPU", {
                              percent: (process.cpuPercent / cores).toFixed(2),
                            })}
                          </div>
                        )}
                      </td>
                      <td>{size(process.memory)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}

function Gauge({
  label,
  value,
  detail,
}: {
  label: string;
  value: number;
  detail: string;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <strong>{value}%</strong>
        <meter min={0} max={100} high={90} value={value} aria-label={label} />
        <span className={styles.muted}>{detail}</span>
      </dd>
    </div>
  );
}

function uptime(seconds: number, t: UiText): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  if (days) return t("{days} d {hours} h", { days, hours });
  if (hours) return t("{hours} h {minutes} min", { hours, minutes });
  return t("{minutes} min", { minutes });
}
