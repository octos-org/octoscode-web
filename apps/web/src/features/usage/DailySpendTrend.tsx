import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OctosUiClient } from "@octos-org/octoscode-client/protocol";
import type {
  UsageAnalytics,
  UsageRollup,
  UsageScope,
} from "@octos-org/octoscode-client/usage";
import { formatUsd } from "../composer-bar/session-usage.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  rangeStart,
  recordedCost,
  type UsageSessionRow,
} from "./usage-model.ts";
import styles from "./DailySpendTrend.module.css";

const dayMs = 86_400_000;
const noKeys: readonly string[] = [];

// These ledger endpoints aggregate one date or one session at a time. Read in
// small batches and withdraw outstanding requests on navigation or refresh.
function useBreakdowns(
  keys: readonly string[],
  read: (key: string, signal: AbortSignal) => Promise<UsageAnalytics>,
  retry: number,
) {
  const [result, setResult] = useState<{
    keys: readonly string[];
    retry: number;
    read: typeof read;
    rows: Map<string, UsageAnalytics | null>;
  }>();
  useEffect(() => {
    const request = new AbortController();
    const rows = new Map<string, UsageAnalytics | null>();
    async function load() {
      for (let i = 0; i < keys.length && !request.signal.aborted; i += 4) {
        await Promise.all(
          keys.slice(i, i + 4).map(async (key) => {
            try {
              rows.set(key, await read(key, request.signal));
            } catch {
              rows.set(key, null);
            }
          }),
        );
        if (!request.signal.aborted)
          setResult({ keys, read, retry, rows: new Map(rows) });
      }
    }
    void load();
    return () => request.abort();
  }, [keys, read, retry]);
  return result?.keys === keys && result.read === read && result.retry === retry
    ? result.rows
    : undefined;
}

interface TrendProps {
  client: OctosUiClient;
  profileId: string;
  scope: UsageScope;
  serverNow: Date;
  summary: UsageAnalytics;
  sessions: readonly UsageSessionRow[];
  locale: string;
}

export function DailySpendTrend({
  client,
  profileId,
  scope,
  serverNow,
  summary,
  sessions,
  locale,
}: TrendProps) {
  const t = useUiText();
  const [selected, setSelected] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const scrollPlot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const plot = scrollPlot.current;
    if (plot) plot.scrollLeft = plot.scrollWidth;
  }, []);
  const heading = useRef<HTMLHeadingElement>(null);
  const start = rangeStart("30d", serverNow)!.getTime();
  const dates = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) =>
        new Date(start + i * dayMs).toISOString().slice(0, 10),
      ),
    [start],
  );
  const totals = useMemo(
    () => new Map(summary.byDay.map(({ key, totals }) => [key, totals])),
    [summary],
  );
  const activeDays = useMemo(
    () => dates.filter((day) => (totals.get(day)?.runCount ?? 0) > 0),
    [dates, totals],
  );
  const readDay = useCallback(
    async (utcDay: string, signal: AbortSignal) =>
      (await client.usageCommands(profileId)).read(scope, { utcDay }, signal),
    [client, profileId, scope],
  );
  const dayRows = useBreakdowns(activeDays, readDay, retry);
  const selectedHasRuns = selected !== null && activeDays.includes(selected);
  const sessionIds = useMemo(
    () => sessions.map((row) => row.sessionId),
    [sessions],
  );
  const readSession = useCallback(
    async (sessionId: string, signal: AbortSignal) =>
      (await client.usageCommands(profileId)).read(
        scope,
        { sessionId, from: new Date(start) },
        signal,
      ),
    [client, profileId, scope, start],
  );
  const sessionRows = useBreakdowns(
    selectedHasRuns ? sessionIds : noKeys,
    readSession,
    retry,
  );
  function showSessions() {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "nearest" });
  }
  useEffect(() => {
    if (selected) showSessions();
  }, [selected]);

  const ranked = [...summary.byModel].sort(
    (a, b) =>
      b.totals.estimatedCostUsd - a.totals.estimatedCostUsd ||
      a.key.localeCompare(b.key),
  );
  const modelKeys = new Set(ranked.map((row) => row.key));
  for (const detail of dayRows?.values() ?? []) {
    for (const model of detail?.byModel ?? []) modelKeys.add(model.key);
  }
  const colors = new Map(
    [...modelKeys].map((key, i) => [
      key,
      i < 6
        ? `var(--dsw-chart-series-${i + 1})`
        : `hsl(${Math.round((i * 137.5) % 360)} 42% 48%)`,
    ]),
  );
  const modelLabel = (key: string) =>
    key === "unknown" ? t("Not reported") : key;
  const days = dates.map((day) => {
    const detail = dayRows?.get(day);
    const total = detail?.totals ?? totals.get(day);
    const hasRuns = Boolean(total?.runCount);
    const cost = hasRuns && total ? recordedCost(total) : 0;
    const models = detail?.byModel ?? [];
    const unknown =
      hasRuns &&
      (cost === null || models.some((m) => recordedCost(m.totals) === null));
    return { day, cost, models, hasRuns, unknown, detail };
  });
  const max = Math.max(0, ...days.map((row) => row.cost ?? 0));
  const matches = selectedHasRuns
    ? sessions.flatMap((session) => {
        const total = sessionRows
          ?.get(session.sessionId)
          ?.byDay.find((row) => row.key === selected)?.totals;
        return total && total.runCount > 0 ? [{ session, total }] : [];
      })
    : [];
  const failedSessions =
    selectedHasRuns && Array.from(sessionRows?.values() ?? []).includes(null);
  const scanning =
    selectedHasRuns && (sessionRows?.size ?? 0) < sessionIds.length;
  const dateLabel = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const costLabel = (cost: number | null) =>
    cost === null ? t("Unknown cost") : formatUsd(cost);
  function select(day: string) {
    if (day === selected) showSessions();
    else setSelected(day);
  }

  return (
    <section className={styles.trend} aria-label={t("Daily spending by model")}>
      <h4>{t("Daily spending by model")}</h4>
      <p className={styles.note}>
        {t(
          "Last 30 UTC days · USD from priced runs. Select a day for its sessions.",
        )}
      </p>
      <div className={styles.plot}>
        <div className={styles.scale} aria-hidden="true">
          <span>{max > 0 ? formatUsd(max) : ""}</span>
          <span>$0</span>
        </div>
        <div className={styles.plotScroll} ref={scrollPlot}>
          <div className={styles.canvas}>
            <div className={styles.columns}>
              {days.map(({ day, cost, models, hasRuns, unknown }) => {
                const amount = hasRuns ? costLabel(cost) : t("No runs");
                const description = [
                  day,
                  amount,
                  unknown && cost !== null ? t("Unknown cost") : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                let running = 0;
                const segments = models
                  .filter((m) => m.totals.estimatedCostUsd > 0 && max > 0)
                  .map((model) => {
                    const height = (100 * model.totals.estimatedCostUsd) / max;
                    running += height;
                    return (
                      <rect
                        key={model.key}
                        x="0"
                        y={100 - running}
                        width="1"
                        height={height}
                        fill={colors.get(model.key)}
                      />
                    );
                  });
                return (
                  <button
                    key={day}
                    type="button"
                    aria-label={description}
                    title={[
                      description,
                      ...models.map(
                        (model) =>
                          modelLabel(model.key) +
                          " · " +
                          costLabel(recordedCost(model.totals)),
                      ),
                    ].join("\n")}
                    aria-pressed={day === selected}
                    onClick={() => select(day)}
                  >
                    <svg
                      aria-hidden="true"
                      className={styles.bar}
                      viewBox="0 0 1 100"
                      preserveAspectRatio="none"
                    >
                      {cost && max ? (
                        <rect
                          x="0"
                          y={100 - (100 * cost) / max}
                          width="1"
                          height={(100 * cost) / max}
                          fill="var(--dsw-alias-border-l2)"
                        />
                      ) : null}
                      {segments}
                    </svg>
                    {unknown && (
                      <span aria-hidden="true" className={styles.mark}>
                        ?
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className={styles.axis} aria-hidden="true">
              {[dates[0]!, dates[14]!, dates[29]!].map((d) => (
                <span key={d}>{dateLabel.format(new Date(d + "T00:00Z"))}</span>
              ))}
            </div>
          </div>
        </div>
      </div>
      <ul className={styles.legend} aria-label={t("Models")}>
        {[...colors].map(([key, color]) => (
          <li key={key}>
            <svg width="10" height="10" aria-hidden="true">
              <rect width="10" height="10" fill={color} />
            </svg>
            {modelLabel(key)}
          </li>
        ))}
        {days.some((d) => d.unknown) && <li>? {t("Unknown cost")}</li>}
      </ul>
      {days.some((d) => d.detail === null) && (
        <p role="status">
          {t("Some model breakdowns could not be read.")}{" "}
          <button type="button" onClick={() => setRetry((n) => n + 1)}>
            {t("Try again")}
          </button>
        </p>
      )}
      {selected && (
        <section className={styles.sessions}>
          <h4 ref={heading} tabIndex={-1}>
            {t("Sessions on {date} (UTC)", { date: selected })}
          </h4>
          {matches.length > 0 && (
            <ul>
              {matches.map(({ session, total }) => (
                <li key={session.sessionId}>
                  <span>{session.title?.trim() || t("Untitled session")}</span>
                  <span>{costLabel(recordedCost(total))}</span>
                </li>
              ))}
            </ul>
          )}
          {scanning && <p role="status">{t("Checking listed sessions…")}</p>}
          {failedSessions && (
            <p role="status">
              {t("Some sessions could not be read.")}{" "}
              <button type="button" onClick={() => setRetry((n) => n + 1)}>
                {t("Try again")}
              </button>
            </p>
          )}
          {!scanning && !failedSessions && !matches.length && (
            <p>{t("No listed sessions recorded runs on this day.")}</p>
          )}
          {selectedHasRuns && (
            <small>
              {t("Only sessions available in the sidebar are listed.")}
            </small>
          )}
        </section>
      )}
      <details>
        <summary>{t("Daily spending data")}</summary>
        <table className={styles.data}>
          <caption className="sr-only">{t("Daily spending by model")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("Date (UTC)")}</th>
              <th scope="col">{t("Model")}</th>
              <th scope="col">{t("Cost")}</th>
            </tr>
          </thead>
          {[...days].reverse().map(({ day, models, hasRuns, detail, cost }) => {
            const entries: readonly (UsageRollup | null)[] = models.length
              ? models
              : [null];
            return (
              <tbody key={day}>
                {entries.map((entry, i) => (
                  <tr key={entry?.key ?? day}>
                    {i === 0 && (
                      <th scope="rowgroup" rowSpan={entries.length}>
                        <button type="button" onClick={() => select(day)}>
                          {day}
                        </button>
                        {hasRuns && <small>{costLabel(cost)}</small>}
                      </th>
                    )}
                    <td>
                      {entry
                        ? modelLabel(entry.key)
                        : !hasRuns
                          ? t("No runs")
                          : detail === undefined
                            ? t("Reading…")
                            : t("Not reported")}
                    </td>
                    <td>
                      {entry
                        ? costLabel(recordedCost(entry.totals))
                        : hasRuns
                          ? "—"
                          : formatUsd(0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            );
          })}
        </table>
      </details>
    </section>
  );
}
