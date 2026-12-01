import type {
  SessionStatusReadResult,
  TokenCostUpdate,
} from "@octos-org/octoscode-client/protocol";
import { isSubscriptionPlan } from "../onboarding/provider-presentation.ts";

/** Session totals as reported by the server; nothing here is estimated locally. */
export interface SessionUsage {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  /** The server's estimate in USD; absent when it reported none. */
  costUsd?: number;
  /** The Session runs on a subscription coding plan: no per-token price applies. */
  plan?: boolean;
}

/**
 * Prefer the live `token_cost_update` for this Session (session-cumulative
 * tokens and cost), else the last `session/status/read` usage. Null when the
 * server has reported neither, or reports nothing used yet: the composer shows
 * nothing rather than zero (美-9).
 */
export function sessionUsage(
  sessionId: string | null | undefined,
  status: SessionStatusReadResult | null | undefined,
  live: TokenCostUpdate | null | undefined,
): SessionUsage | null {
  if (!sessionId) return null;
  const plan =
    status?.session_id === sessionId &&
    isSubscriptionPlan(status.model?.provider);
  if (live && live.sessionId === sessionId) {
    const usd = !live.currency || live.currency.toUpperCase() === "USD";
    return anythingUsed(plan, {
      inputTokens: live.inputTokens ?? 0,
      outputTokens: live.outputTokens ?? 0,
      cachedTokens: live.cacheReadTokens ?? 0,
      ...(usd && live.sessionCost !== undefined
        ? { costUsd: live.sessionCost }
        : {}),
    });
  }
  if (!status || status.session_id !== sessionId) return null;
  const usage = status.usage ?? {};
  return anythingUsed(plan, {
    inputTokens: usage.input_tokens ?? 0,
    outputTokens: usage.output_tokens ?? 0,
    cachedTokens: usage.cached_input_tokens ?? 0,
    ...(usage.estimated_cost_micros_usd !== undefined
      ? { costUsd: usage.estimated_cost_micros_usd / 1_000_000 }
      : {}),
  });
}

/**
 * The chip counts input + output; cached tokens are part of the input. A plan
 * drops the server's per-token estimate, which would read as a charge.
 */
function anythingUsed(plan: boolean, usage: SessionUsage): SessionUsage | null {
  const { inputTokens, outputTokens, cachedTokens } = usage;
  const shown: SessionUsage = plan
    ? { inputTokens, outputTokens, cachedTokens, plan }
    : usage;
  return shown.inputTokens + shown.outputTokens > 0 || (shown.costUsd ?? 0) > 0
    ? shown
    : null;
}

/** N89: formatters are made once; every row asked for a new one per render. */
const formats = new Map<string, Intl.NumberFormat>();
function numberFormat(
  key: string,
  locale: string,
  options: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  let format = formats.get(key);
  if (!format)
    formats.set(key, (format = new Intl.NumberFormat(locale, options)));
  return format;
}

export function formatTokenCount(value: number, locale: string): string {
  const notation = value >= 10_000 ? "compact" : "standard";
  return numberFormat(`tokens:${locale}:${notation}`, locale, {
    notation,
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatUsd(value: number): string {
  const small = value > 0 && value < 0.01;
  return numberFormat(`usd:${small}`, "en-US", {
    style: "currency",
    currency: "USD",
    ...(small
      ? { maximumSignificantDigits: 2 }
      : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  }).format(value);
}
