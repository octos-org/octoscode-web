import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { OctosUiClient } from "@octos-org/octoscode-client/protocol";
import {
  UsageReadError,
  type UsageQuery,
} from "@octos-org/octoscode-client/usage";
import { formatUsd } from "../composer-bar/session-usage.ts";
import type { UiText } from "../preferences/ui-text.tsx";
import { rangeStart, recordedCost } from "./usage-model.ts";

export type SpendingLimits = { daily: number | null; session: number | null };
const OFF: SpendingLimits = { daily: null, session: null };
const STORAGE_KEY = "octoscode.web.spending-limits.v1";
const periods = ["daily", "session"] as const;
type Period = (typeof periods)[number];
type Spend = { amount: number | null; unpriced: boolean; stale?: boolean };
type Reading = Partial<Record<Period, Spend | undefined>>;
const UNKNOWN: Spend = { amount: null, unpriced: true };

function loadLimits(): SpendingLimits {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    const limit = (n: unknown) =>
      typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
    return { daily: limit(saved?.daily), session: limit(saved?.session) };
  } catch {
    return OFF;
  }
}

async function readSpend(
  client: OctosUiClient,
  profileId: string,
  sessionId: string,
  limits: SpendingLimits,
  signal: AbortSignal,
): Promise<Reading> {
  const usage = await client.usageCommands(profileId);
  const { scope, serverNow } = await usage.scope(signal);
  const today = rangeStart("today", serverNow);
  async function read(query: UsageQuery): Promise<Spend | undefined> {
    try {
      const data = await usage.read(scope, query, signal);
      return {
        amount: data.totals.runCount ? recordedCost(data.totals) : 0,
        unpriced: data.byModel.some(
          (model) =>
            model.totals.runCount > 0 && recordedCost(model.totals) === null,
        ),
      };
    } catch {
      return undefined;
    }
  }
  const [daily, session] = await Promise.all([
    limits.daily !== null && today ? read({ from: today }) : undefined,
    limits.session !== null ? read({ sessionId }) : undefined,
  ]);
  return { daily, session };
}

function notices(limits: SpendingLimits, reading: Reading, t: UiText) {
  const messages: string[] = [];
  const reached: string[] = [];
  for (const period of periods) {
    const limit = limits[period];
    if (limit === null) continue;
    const label = period === "daily" ? t("Today (UTC)") : t("This session");
    const { amount, unpriced, stale } = reading[period] ?? UNKNOWN;
    if (stale) {
      if (amount !== null && amount >= limit) {
        const message = t(
          "{period}: current spending is unknown. The last recorded amount ({amount}) reached the {limit} limit.",
          {
            period: label,
            amount: formatUsd(amount),
            limit: formatUsd(limit),
          },
        );
        messages.push(message);
        reached.push(message);
      } else {
        messages.push(t("{period}: spending is unknown.", { period: label }));
      }
      continue;
    }
    if (amount !== null && amount >= limit * 0.8) {
      const values = {
        period: label,
        amount: formatUsd(amount),
        limit: formatUsd(limit),
      };
      const message =
        amount >= limit
          ? t("{period} spending limit reached ({amount} of {limit}).", values)
          : t(
              "{period} spending is near the limit ({amount} of {limit}).",
              values,
            );
      messages.push(message);
      if (amount >= limit) reached.push(message);
    }
    if (amount === null)
      messages.push(t("{period}: spending is unknown.", { period: label }));
    else if (unpriced)
      messages.push(
        t("{period}: spending for unpriced models is unknown.", {
          period: label,
        }),
      );
  }
  return { messages, reached };
}

export function useSpendingLimits(
  client: OctosUiClient | null,
  profileId: string,
  sessionId: string | undefined,
  authorityKey: string,
  turnId: string | null,
  t: UiText,
) {
  const [limits, setLimits] = useState(loadLimits);
  const enabled = limits.daily !== null || limits.session !== null;
  const target = useMemo(
    () => ({ client, profileId, sessionId, authorityKey, limits }),
    [client, profileId, sessionId, authorityKey, limits],
  );
  const current = useRef<typeof target | null>(null);
  useLayoutEffect(() => {
    current.current = target;
    return () => {
      current.current = null;
    };
  }, [target]);
  const [snapshot, setSnapshot] = useState<{
    target: typeof target;
    reading: Reading;
  } | null>(null);
  const lastReading = useRef<typeof snapshot>(null);
  const pending = useRef<typeof target | null>(null);
  const [checking, setChecking] = useState<typeof target | null>(null);
  const latest = useRef(0);
  // auth/me 404: this server does not know the token's user, so no reading
  // can succeed on this connection. Stop asking until the connection changes.
  const unknownUser = useRef<{
    client: OctosUiClient;
    authorityKey: string;
  } | null>(null);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === null || event.key === STORAGE_KEY)
        setLimits(loadLimits());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  async function refresh(signal: AbortSignal) {
    const seq = ++latest.current;
    const known =
      unknownUser.current?.client !== client ||
      unknownUser.current.authorityKey !== authorityKey;
    const reading: Reading =
      client && sessionId && known
        ? await readSpend(client, profileId, sessionId, limits, signal).catch(
            (reason: unknown): Reading => {
              if (
                reason instanceof UsageReadError &&
                reason.kind === "probe-failed" &&
                reason.status === 404
              )
                unknownUser.current = { client, authorityKey };
              return {};
            },
          )
        : {};
    for (const period of periods) {
      const previous =
        lastReading.current?.target === target
          ? lastReading.current.reading[period]
          : undefined;
      if (!reading[period] && previous)
        reading[period] = { ...previous, stale: true };
    }
    if (current.current === target && latest.current === seq) {
      lastReading.current = { target, reading };
      setSnapshot(lastReading.current);
    }
    return reading;
  }

  useEffect(() => {
    if (!enabled || !client || !sessionId) return;
    const controller = new AbortController();
    const update = () => {
      if (document.visibilityState === "visible")
        void refresh(
          AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
        );
    };
    update();
    // Other sessions can spend against today's limit while this tab is open.
    const timer = window.setInterval(update, 60_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      ++latest.current;
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [target, turnId]);

  const messages =
    !enabled || !sessionId
      ? []
      : checking === target || snapshot?.target !== target
        ? [t("Checking recorded spending…")]
        : notices(limits, snapshot.reading, t).messages;

  return {
    limits,
    enabled,
    messages,
    save(next: SpendingLimits) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        setLimits(next);
        return true;
      } catch {
        return false;
      }
    },
    async allowSend(stillCurrent: () => boolean) {
      if (pending.current === target) return false;
      pending.current = target;
      setChecking(target);
      try {
        const reading = await refresh(AbortSignal.timeout(5000));
        if (current.current !== target || !stillCurrent()) return false;
        const { reached } = notices(limits, reading, t);
        return (
          !reached.length ||
          window.confirm(
            [...reached, t("Send this request anyway?")].join("\n"),
          )
        );
      } finally {
        if (pending.current === target) pending.current = null;
        setChecking((prior) => (prior === target ? null : prior));
      }
    },
  };
}
