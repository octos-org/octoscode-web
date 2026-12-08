import { serverApiUrl } from "@octos-org/octoscode-client/server-url";
import type { UiText } from "../preferences/ui-text.tsx";
import { submitInWindow } from "./dispatch-window.ts";
import { isRecord } from "../../shared/guards.ts";

export class SwarmHttpError extends Error {
  constructor(readonly status: number) {
    super(String(status));
  }
}

function invalid(): never {
  throw new Error("Unexpected Swarm response");
}
function record(value: unknown) {
  return isRecord(value) ? value : invalid();
}
function str(value: unknown) {
  return typeof value === "string" ? value : invalid();
}
function num(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : invalid();
}
function bool(value: unknown) {
  return typeof value === "boolean" ? value : invalid();
}
function rows<T>(value: unknown, project: (row: Record<string, unknown>) => T) {
  return Array.isArray(value)
    ? value.map((item) => project(record(item)))
    : invalid();
}
function dispatch(row: Record<string, unknown>) {
  return {
    id: str(row.dispatch_id),
    contract: str(row.contract_id),
    outcome: str(row.outcome),
    completed: num(row.completed_subtasks),
    total: num(row.total_subtasks),
    topology: str(row.topology),
  };
}
// A path segment of "." or ".." is normalized by URL even when percent-encoded.
function segment(id: string) {
  if (!id || id === "." || id === "..") throw new Error("Invalid dispatch ID");
  return encodeURIComponent(id);
}

export function swarmApi(endpoint: string, token: string, t: UiText) {
  async function request(
    path: string,
    signal: AbortSignal,
    body?: unknown,
    stream = false,
  ) {
    const url = serverApiUrl(endpoint, path);
    if (stream)
      url.searchParams.set(
        "kinds",
        "swarm_dispatch,swarm_review_decision,sub_agent_dispatch,cost_attribution",
      );
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const keepalive =
      payload !== undefined && new Blob([payload]).size <= 65536;
    const init: RequestInit = {
      method: payload === undefined ? "GET" : "POST",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      // Leaving a view cancels its reads. An explicitly submitted dispatch
      // or review can still finish on Core after the browser stops observing it.
      ...(payload === undefined ? { signal } : {}),
      headers: {
        Accept: stream ? "text/event-stream" : "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(payload ? { "Content-Type": "application/json" } : {}),
      },
      ...(payload ? { body: payload, keepalive } : {}),
    };
    const response =
      path === "swarm/dispatch" && !keepalive
        ? await submitInWindow(url, init, t)
        : await fetch(url, init);
    if (!response.ok) throw new SwarmHttpError(response.status);
    return response;
  }
  async function json(path: string, signal: AbortSignal, body?: unknown) {
    return record(await (await request(path, signal, body)).json());
  }
  return {
    async list(signal: AbortSignal) {
      return rows(
        (await json("swarm/dispatches", signal)).dispatches,
        dispatch,
      );
    },
    async detail(id: string, signal: AbortSignal) {
      const row = await json("swarm/dispatches/" + segment(id), signal);
      if (row.dispatch_id !== id) invalid();
      return {
        ...dispatch(row),
        finalized: bool(row.finalized),
        subtasks: rows(row.subtasks, (sub) => ({
          id: str(sub.contract_id),
          label: str(sub.label ?? sub.contract_id),
          status: str(sub.status),
          output: str(sub.output),
          error: str(sub.error ?? ""),
          attempts: num(sub.attempts),
        })),
        validators: rows(row.validator_evidence, (v) => ({
          name: str(v.name),
          passed: bool(v.passed),
          message: str(v.message ?? ""),
        })),
        accepted:
          row.review_accepted == null ? null : bool(row.review_accepted),
        reviewer: str(row.review_reviewer ?? ""),
        notes: str(row.review_notes ?? ""),
      };
    },
    async costs(id: string, signal: AbortSignal) {
      const row = await json("cost/attributions/" + segment(id), signal);
      if (row.dispatch_id !== id) invalid();
      return {
        total: num(row.total_cost_usd),
        rows: rows(row.attributions, (a) => ({
          id: str(a.attribution_id),
          contract: str(a.contract_id),
          model: str(a.model),
          cost: num(a.cost_usd),
          input: num(a.tokens_in),
          output: num(a.tokens_out),
        })),
      };
    },
    async start(id: string, contract: object, signal: AbortSignal) {
      const result = await json("swarm/dispatch", signal, {
        ...contract,
        schema_version: 1,
        dispatch_id: id,
      });
      if (result.dispatch_id !== id) invalid();
    },
    async review(
      id: string,
      accepted: boolean,
      reviewer: string,
      notes: string,
      signal: AbortSignal,
    ) {
      const result = await json(
        "swarm/dispatches/" + segment(id) + "/review",
        signal,
        {
          schema_version: 1,
          accepted,
          reviewer,
          notes,
        },
      );
      if (
        result.dispatch_id !== id ||
        result.accepted !== accepted ||
        result.reviewer !== reviewer
      )
        invalid();
    },
    // REST owns the visible snapshot. Even an event without a dispatch id can
    // invalidate it, but its payload must never be attributed to the selection.
    async watch(
      signal: AbortSignal,
      connected: () => void,
      invalidate: () => void,
    ) {
      const response = await request("events/harness", signal, undefined, true);
      if (
        !response.headers
          .get("content-type")
          ?.startsWith("text/event-stream") ||
        !response.body
      )
        invalid();
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      let tail = "";
      try {
        connected();
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          const lines = (tail + value).split("\n");
          tail = lines.pop() ?? "";
          if (lines.some((line) => line.startsWith("data:"))) invalidate();
        }
      } finally {
        reader.releaseLock();
      }
    },
  };
}

export type SwarmApi = ReturnType<typeof swarmApi>;
export type DispatchRow = Awaited<ReturnType<SwarmApi["list"]>>[number];
export type DispatchDetail = Awaited<ReturnType<SwarmApi["detail"]>>;
export type DispatchCosts = Awaited<ReturnType<SwarmApi["costs"]>>;
