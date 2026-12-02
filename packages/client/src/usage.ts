import { serverApiUrl } from "./media.ts";
import { isRecord } from "./rpc.ts";

/**
 * Core #1376 persistent usage ledger, read over its authenticated REST routes
 * (`/api/my/usage`, `/api/admin/profiles/{id}/usage`, each with a
 * `/sessions/{id}` form). The ledger has no WebSocket method; these are the
 * routes Core's own typed client reads.
 *
 * Ledger `input_tokens` exclude cache reads and writes: the full prompt is
 * `input + cache_read + cache_write`. `estimated_cost_usd` sums only the runs
 * the server priced, so 0 also means "no run had a price".
 */
export interface UsageTotals {
  readonly runCount: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
  readonly estimatedCostUsd: number;
}

export interface UsageRollup {
  readonly key: string;
  readonly totals: UsageTotals;
}

/** Only the server's own groupings; nothing here is summed in the browser. */
export interface UsageAnalytics {
  readonly totals: UsageTotals;
  /** Keyed by UTC calendar day, `YYYY-MM-DD`. */
  readonly byDay: readonly UsageRollup[];
  readonly byModel: readonly UsageRollup[];
}

/**
 * Whose ledger to read. An admin token's `/api/my/usage` is the `admin`
 * profile's ledger, not the profile its Sessions run under, so an admin reads
 * that profile through the admin route instead; everyone else reads their own.
 */
export type UsageScope =
  | { readonly kind: "mine" }
  | { readonly kind: "profile"; readonly profileId: string };

export type UsageQuery = { readonly sessionId?: string } & (
  | { readonly utcDay: string; readonly from?: never; readonly to?: never }
  | { readonly utcDay?: never; readonly from?: Date; readonly to?: Date }
);

export type UsageFailure =
  | "unsupported"
  | "signed-out"
  | "forbidden"
  | "invalid"
  | "failed"
  /** The auth/me probe failed — never read as "the server has no ledger". */
  | "probe-failed";

export class UsageReadError extends Error {
  readonly kind: UsageFailure;
  readonly status: number | null;

  constructor(kind: UsageFailure, status: number | null) {
    super(
      status === null
        ? `Usage request failed (${kind})`
        : `Usage request failed with HTTP ${status}`,
    );
    this.name = "UsageReadError";
    this.kind = kind;
    this.status = status;
  }
}

export function createUsageCommands(options: {
  endpoint: string;
  token?: string;
  /** The profile this connection's Sessions run under. */
  profileId: string;
  fetch?: typeof fetch;
}) {
  const send = options.fetch ?? globalThis.fetch;
  async function get(
    url: URL,
    signal?: AbortSignal,
  ): Promise<{ value: unknown; serverTime: Date | null }> {
    const headers = new Headers({ Accept: "application/json" });
    if (options.token?.trim())
      headers.set("Authorization", "Bearer " + options.token.trim());
    let response: Response;
    try {
      response = await send(url, {
        method: "GET",
        headers,
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        ...(signal ? { signal } : {}),
      });
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") throw cause;
      throw new UsageReadError("failed", null);
    }
    // Bodies are never projected: they may echo private paths.
    if (!response.ok)
      throw new UsageReadError(failureFor(response.status), response.status);
    try {
      return {
        value: await response.json(),
        // The server's own clock (RFC 7231 Date header) anchors the period
        // windows; the browser clock is never consulted for them (T-0432).
        serverTime: readServerTime(response),
      };
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") throw cause;
      throw new UsageReadError("invalid", response.status);
    }
  }
  return {
    async scope(
      signal?: AbortSignal,
    ): Promise<{ scope: UsageScope; serverNow: Date | null }> {
      try {
        const { value, serverTime } = await get(
          serverApiUrl(options.endpoint, "auth/me"),
          signal,
        );
        return {
          scope: usageScope(value, options.profileId),
          serverNow: serverTime,
        };
      } catch (reason) {
        // An auth/me 404 is a probe failure (older server or route gone),
        // never "the server keeps no usage ledger" (T-0432).
        if (reason instanceof UsageReadError && reason.kind === "unsupported")
          throw new UsageReadError("probe-failed", reason.status);
        throw reason;
      }
    },
    async read(
      scope: UsageScope,
      query: UsageQuery = {},
      signal?: AbortSignal,
    ): Promise<UsageAnalytics> {
      const url = serverApiUrl(options.endpoint, usageRoute(scope, query));
      if (query.utcDay !== undefined) {
        // Core's upper bound is inclusive and its timestamps have nanosecond precision.
        url.searchParams.set("from", query.utcDay + "T00:00:00Z");
        url.searchParams.set("to", query.utcDay + "T23:59:59.999999999Z");
      } else {
        if (query.from) url.searchParams.set("from", query.from.toISOString());
        if (query.to) url.searchParams.set("to", query.to.toISOString());
      }
      const { value } = await get(url, signal);
      const analytics = parseUsageAnalytics(value);
      if (!analytics) throw new UsageReadError("invalid", null);
      return analytics;
    },
  };
}

export type UsageCommands = ReturnType<typeof createUsageCommands>;

/** `auth/me` says who the token is; a tenant host already scopes `/api/my`. */
export function usageScope(me: unknown, profileId: string): UsageScope {
  const user = isRecord(me) && isRecord(me.user) ? me.user : null;
  if (
    user?.role === "admin" &&
    !(isRecord(me) && me.scoped_profile) &&
    profileId.trim()
  )
    return { kind: "profile", profileId: profileId.trim() };
  return { kind: "mine" };
}

function usageRoute(scope: UsageScope, query: UsageQuery): string {
  const base =
    scope.kind === "profile"
      ? `admin/profiles/${encodeURIComponent(scope.profileId)}/usage`
      : "my/usage";
  return query.sessionId
    ? `${base}/sessions/${encodeURIComponent(query.sessionId)}`
    : base;
}

function failureFor(status: number): UsageFailure {
  // 503: the server keeps no profile store, so no ledger either.
  if (status === 404 || status === 405 || status === 503) return "unsupported";
  if (status === 401) return "signed-out";
  if (status === 403) return "forbidden";
  return "failed";
}

function readServerTime(response: Response): Date | null {
  const header = response.headers.get("date");
  if (!header) return null;
  const parsed = Date.parse(header);
  return Number.isFinite(parsed) ? new Date(parsed) : null;
}

export function parseUsageAnalytics(value: unknown): UsageAnalytics | null {
  if (!isRecord(value)) return null;
  const totals = parseTotals(value.totals);
  const byDay = parseRollups(value.by_day);
  const byModel = parseRollups(value.by_model);
  if (!totals || !byDay || !byModel) return null;
  return { totals, byDay, byModel };
}

function parseRollups(value: unknown): UsageRollup[] | null {
  if (!Array.isArray(value) || value.length > 10_000) return null;
  const rollups: UsageRollup[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.key !== "string") return null;
    const totals = parseTotals(entry.totals);
    if (!totals) return null;
    rollups.push({ key: entry.key, totals });
  }
  return rollups;
}

function parseTotals(value: unknown): UsageTotals | null {
  if (!isRecord(value)) return null;
  const count = (field: unknown, optional = false) =>
    field === undefined && optional
      ? 0
      : typeof field === "number" && Number.isSafeInteger(field) && field >= 0
        ? field
        : null;
  const runCount = count(value.run_count);
  const inputTokens = count(value.input_tokens);
  const outputTokens = count(value.output_tokens);
  // Ledgers older than the cache fields omit them; Core reads those as 0.
  const cacheReadTokens = count(value.cache_read_tokens, true);
  const cacheWriteTokens = count(value.cache_write_tokens, true);
  const cost = value.estimated_cost_usd;
  if (
    runCount === null ||
    inputTokens === null ||
    outputTokens === null ||
    cacheReadTokens === null ||
    cacheWriteTokens === null ||
    typeof cost !== "number" ||
    !Number.isFinite(cost) ||
    cost < 0
  )
    return null;
  return {
    runCount,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    estimatedCostUsd: cost,
  };
}

export type ProfileSpendLimits = {
  daily_microusd: number | null;
  per_session_microusd: number | null;
};

export function readProfileLimits(value: unknown) {
  const integer = (n: unknown): n is number =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
  const ceiling = (n: unknown): n is number | null => n === null || integer(n);
  if (
    !isRecord(value) ||
    !isRecord(value.target) ||
    value.target.kind !== "profile" ||
    !integer(value.revision) ||
    !isRecord(value.limits) ||
    !ceiling(value.limits.daily_microusd) ||
    !ceiling(value.limits.per_session_microusd)
  )
    return null;
  return {
    revision: value.revision,
    limits: {
      daily_microusd: value.limits.daily_microusd,
      per_session_microusd: value.limits.per_session_microusd,
    },
  };
}
