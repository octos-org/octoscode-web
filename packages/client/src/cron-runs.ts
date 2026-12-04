import { isRecord } from "./rpc.ts";
import type { CronCreateSchedule } from "./cron.ts";

export const CRON_MANAGEMENT = "cron.management.v1";
export const CRON_UPDATE = "cron/update";
export const CRON_RUN_NOW = "cron/run_now";
export const CRON_RUNS = "cron/runs";

export interface CronPatch {
  message?: string;
  schedule?: CronCreateSchedule;
  timezone?: string | null;
  starts_at_ms?: number | null;
  ends_at_ms?: number | null;
}

const statuses = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "interrupted",
  "unknown",
] as const;
type Status = (typeof statuses)[number];
export interface CronRun {
  run_id: string;
  trigger: "scheduled" | "manual" | "event";
  at_ms: number;
  status: Status;
  ended_at_ms?: number;
  error?: string;
  turn_id?: string;
  artifacts?: string[];
  cost_usd?: number;
}
export const isInstant = (x: unknown): x is number =>
  typeof x === "number" &&
  Number.isSafeInteger(x) &&
  x >= 0 &&
  x <= 8640000000000000;

function isRun(x: unknown): x is CronRun {
  return (
    isRecord(x) &&
    typeof x.run_id === "string" &&
    !!x.run_id &&
    (x.trigger === "scheduled" ||
      x.trigger === "manual" ||
      x.trigger === "event") &&
    isInstant(x.at_ms) &&
    statuses.some((status) => status === x.status) &&
    (x.ended_at_ms === undefined || isInstant(x.ended_at_ms)) &&
    (x.error === undefined || typeof x.error === "string") &&
    (x.turn_id === undefined || typeof x.turn_id === "string") &&
    (x.artifacts === undefined ||
      (Array.isArray(x.artifacts) &&
        x.artifacts.every((path) => typeof path === "string"))) &&
    (x.cost_usd === undefined ||
      (typeof x.cost_usd === "number" &&
        Number.isFinite(x.cost_usd) &&
        x.cost_usd >= 0))
  );
}

export function parseRuns(value: unknown, jobId: string) {
  if (
    !isRecord(value) ||
    value.job_id !== jobId ||
    !Array.isArray(value.runs) ||
    !value.runs.every(isRun) ||
    !(
      value.next_cursor === null ||
      (typeof value.next_cursor === "string" && value.next_cursor.length > 0)
    )
  )
    throw new Error("Invalid scheduled run history");
  return { runs: value.runs, cursor: value.next_cursor };
}
