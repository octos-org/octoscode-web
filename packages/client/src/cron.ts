import { isRecord } from "./rpc.ts";
import { supportsFeature, supportsMethod } from "./interaction.ts";
import {
  CORE_UI_FEATURES,
  CORE_UI_METHODS,
} from "./generated/core-contract.ts";
import type { UiProtocolCapabilities } from "./types.ts";

import {
  CRON_MANAGEMENT,
  CRON_RUN_NOW,
  CRON_UPDATE,
  CRON_RUNS,
  isInstant,
  parseRuns,
  type CronPatch,
} from "./cron-runs.ts";
export {
  CRON_MANAGEMENT,
  CRON_RUN_NOW,
  CRON_UPDATE,
  CRON_RUNS,
  type CronRun,
  type CronPatch,
} from "./cron-runs.ts";

export const CRON_CREATE = "cron/create";
export const CRON_DELETE = "cron/delete";

export type CronCreateSchedule =
  | { kind: "Folder"; path: string }
  | { kind: "Webhook"; key_env: string }
  | { kind: "Email"; account_env: string; folder: string }
  | { kind: "At"; at_ms: number }
  | { kind: "Every"; every_ms: number }
  | { kind: "Cron"; expr: string };

export interface CronCreateParams {
  session_id: string;
  schedule: CronCreateSchedule;
  message: string;
  deliver?: boolean;
  channel?: string;
  chat_id?: string;
  mode?: "agent" | "notify";
  timezone?: string;
  starts_at_ms?: number;
  ends_at_ms?: number;
}

export interface CronJob {
  id: string;
  name: string;
  enabled: boolean;
  schedule: unknown;
  message: string;
  channel?: string | null | undefined;
  eventHistory?: boolean;
  lastRun?: string | null | undefined;
  lastStatus?: string | null | undefined;
  lastError?: string | null | undefined;
  nextRun?: number | null | undefined;
  revision?: string;
  startsAt?: number;
  endsAt?: number;
  nextIn?: string | null | undefined;
  timezone?: string | null | undefined;
  /** The Session a run delivers to; absent on jobs not created from one. */
  originSessionId?: string | undefined;
}
export interface CronListResult {
  folderTriggerSupported?: boolean;
  webhookTriggerSupported?: boolean;
  emailTriggerSupported?: boolean;
  jobs: CronJob[];
  count: number;
  gatewayRunning: boolean;
  truncated: boolean;
}

const text = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 8192;
const count = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const nullable = (value: unknown) =>
  value === undefined || value === null || text(value);
const nullableTimestamp = (value: unknown) =>
  value === undefined || value === null || count(value);

export function parseCronJob(value: unknown): CronJob | null {
  if (
    !isRecord(value) ||
    !text(value.id) ||
    !text(value.name) ||
    typeof value.enabled !== "boolean" ||
    !text(value.message) ||
    !nullable(value.channel) ||
    !nullable(value.last_run) ||
    !nullable(value.last_status) ||
    !nullable(value.last_error) ||
    !nullableTimestamp(value.next_run) ||
    !nullable(value.next_in) ||
    !nullable(value.timezone)
  ) {
    return null;
  }
  return {
    ...(typeof value.revision === "string" && value.revision
      ? { revision: value.revision }
      : {}),
    ...(isInstant(value.starts_at_ms) ? { startsAt: value.starts_at_ms } : {}),
    ...(isInstant(value.ends_at_ms) ? { endsAt: value.ends_at_ms } : {}),
    id: value.id,
    name: value.name,
    enabled: value.enabled,
    schedule: value.schedule,
    message: value.message,
    ...(value.event_history === true ? { eventHistory: true } : {}),
    channel: value.channel as string | null | undefined,
    lastRun: value.last_run as string | null | undefined,
    lastStatus: value.last_status as string | null | undefined,
    lastError: value.last_error as string | null | undefined,
    nextRun: value.next_run as number | null | undefined,
    nextIn: value.next_in as string | null | undefined,
    timezone: value.timezone as string | null | undefined,
    ...(isRecord(value.origin) && text(value.origin.session_id)
      ? { originSessionId: value.origin.session_id }
      : {}),
  };
}

export function parseCronList(value: unknown): CronListResult | null {
  if (
    !isRecord(value) ||
    !Array.isArray(value.jobs) ||
    !count(value.count) ||
    typeof value.gateway_running !== "boolean" ||
    (value.truncated !== undefined && typeof value.truncated !== "boolean")
  ) {
    return null;
  }
  const jobs = value.jobs.map(parseCronJob);
  return jobs.some((job) => job === null)
    ? null
    : {
        ...(value.folder_trigger_supported === true
          ? { folderTriggerSupported: true }
          : {}),
        ...(value.webhook_trigger_supported === true
          ? { webhookTriggerSupported: true }
          : {}),
        ...(value.email_trigger_supported === true
          ? { emailTriggerSupported: true }
          : {}),
        jobs: jobs as CronJob[],
        count: value.count,
        gatewayRunning: value.gateway_running,
        truncated: value.truncated === true,
      };
}

export function createCronCommands(
  client: { request(method: string, params: unknown): Promise<unknown> },
  capabilities: UiProtocolCapabilities,
) {
  function available(method: string) {
    if (
      !supportsFeature(
        capabilities,
        CORE_UI_FEATURES.AUXILIARY_REST_TO_WS_V1,
      ) ||
      !supportsMethod(capabilities, method)
    ) {
      throw new Error(`${method} is not advertised by this server`);
    }
  }
  function management(method: string) {
    available(method);
    if (!supportsFeature(capabilities, CRON_MANAGEMENT))
      throw new Error("Scheduled job management is unavailable");
  }
  return {
    async list(sessionId?: string): Promise<CronListResult> {
      available(CORE_UI_METHODS.CRON_LIST);
      const value = await client.request(
        CORE_UI_METHODS.CRON_LIST,
        sessionId ? { session_id: sessionId } : {},
      );
      const parsed = parseCronList(value);
      if (!parsed) throw new Error("Invalid cron job list");
      return parsed;
    },
    async toggle(
      jobId: string,
      enabled: boolean,
      sessionId?: string,
    ): Promise<CronJob> {
      available(CORE_UI_METHODS.CRON_TOGGLE);
      if (!text(jobId)) throw new Error("A cron job id is required");
      const value = await client.request(CORE_UI_METHODS.CRON_TOGGLE, {
        job_id: jobId,
        enabled,
        ...(sessionId ? { session_id: sessionId } : {}),
      });
      if (!isRecord(value)) throw new Error("Invalid cron toggle result");
      const job = parseCronJob(value.job);
      if (!job || job.id !== jobId) {
        throw new Error("Invalid or mismatched cron job");
      }
      return job;
    },
    async runNow(session_id: string, job_id: string, request_id: string) {
      management(CRON_RUN_NOW);
      const reply = await client.request(CRON_RUN_NOW, {
        session_id,
        job_id,
        request_id,
      });
      if (
        !isRecord(reply) ||
        reply.job_id !== job_id ||
        !text(reply.run_id) ||
        !reply.run_id
      )
        throw new Error("Invalid manual run receipt");
      return reply.run_id;
    },
    async update(
      session_id: string,
      job_id: string,
      expected_revision: string,
      patch: CronPatch,
    ) {
      management(CRON_UPDATE);
      const reply = await client.request(CRON_UPDATE, {
        session_id,
        job_id,
        expected_revision,
        patch,
      });
      const job = isRecord(reply) && parseCronJob(reply.job);
      if (!job || job.id !== job_id || !job.revision)
        throw new Error("Invalid scheduled job update");
      return job;
    },
    async runs(session_id: string, job_id: string, cursor?: string) {
      management(CRON_RUNS);
      return parseRuns(
        await client.request(CRON_RUNS, {
          session_id,
          job_id,
          ...(cursor ? { cursor } : {}),
        }),
        job_id,
      );
    },
    async create(params: CronCreateParams): Promise<CronJob> {
      available(CRON_CREATE);
      if (
        (params.starts_at_ms !== undefined ||
          params.ends_at_ms !== undefined) &&
        !supportsFeature(capabilities, CRON_MANAGEMENT)
      )
        throw new Error("A validity window is not supported by this server");
      if (!text(params.session_id) || !params.message.trim()) {
        throw new Error("A session and non-empty cron message are required");
      }
      const value = await client.request(CRON_CREATE, params);
      if (!isRecord(value)) throw new Error("Invalid cron create result");
      const job = parseCronJob(value.job);
      if (!job) throw new Error("Invalid cron job returned by create");
      return job;
    },
    async delete(sessionId: string, jobId: string): Promise<void> {
      available(CRON_DELETE);
      if (!text(sessionId) || !text(jobId)) {
        throw new Error("A session and cron job id are required");
      }
      const value = await client.request(CRON_DELETE, {
        session_id: sessionId,
        job_id: jobId,
      });
      if (!isRecord(value) || value.deleted !== true) {
        throw new Error("Invalid cron delete result");
      }
    },
  };
}
