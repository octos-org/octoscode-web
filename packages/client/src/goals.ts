import { CORE_UI_METHODS } from "./generated/core-contract.ts";
import { isRecord } from "./rpc.ts";

/**
 * Octos 3.0 goals & automations (`goals.v1`): recurring local-timezone schedules
 * (cron / interval) and bounded multi-turn goals with IM delivery, run history,
 * and one-click redelivery.
 */
export const GOAL_METHODS = {
  LIST: "goal/list",
  CREATE: "goal/create",
  UPDATE: "goal/update",
  RUN_NOW: "goal/run_now",
  DELETE: "goal/delete",
  RUNS_LIST: "goal/runs/list",
  REDELIVER: "goal/redeliver",
} as const;

export type GoalStatus =
  "active" | "paused" | "completed" | "failed" | "cancelled";

export interface Goal {
  id: string;
  title: string;
  prompt: string;
  status: GoalStatus;
  sessionId: string;
  profileId: string;
  workspaceRoot: string;
  maxTurns: number;
  turnsRun: number;
  intervalSecs: number | null;
  cronExpr: string | null;
  timezone: string | null;
  deliveryChannelId: string | null;
  deliveryChatId: string | null;
  lastSummary: string | null;
  lastError: string | null;
  lastRunAt: string | null;
  lastDeliveryStatus: string | null;
  lastDeliveryError: string | null;
  updatedAt: string;
}

export interface GoalDeliverable {
  handle: string;
  filename: string;
  mimeType: string | null;
  sizeBytes: number | null;
}

export interface GoalRun {
  id: string;
  goalId: string;
  turnId: string;
  turnNumber: number;
  status: "running" | "succeeded" | "failed" | "cancelled" | string;
  startedAt: string;
  finishedAt: string | null;
  summary: string | null;
  outputText: string | null;
  error: string | null;
  deliveryStatus: string | null;
  deliveryError: string | null;
  deliverables: GoalDeliverable[];
}

export interface GoalDraft {
  title: string;
  prompt: string;
  workspaceRoot?: string | undefined;
  maxTurns?: number | undefined;
  intervalSecs?: number | undefined;
  cronExpr?: string | undefined;
  timezone?: string | undefined;
  deliveryChannelId?: string | undefined;
  deliveryChatId?: string | undefined;
}

export interface GoalUpdatePatch {
  title?: string | undefined;
  prompt?: string | undefined;
  status?: GoalStatus | undefined;
  maxTurns?: number | undefined;
  intervalSecs?: number | null | undefined;
  cronExpr?: string | null | undefined;
  timezone?: string | null | undefined;
  deliveryChannelId?: string | null | undefined;
  deliveryChatId?: string | null | undefined;
}

const STATUSES = new Set([
  "active",
  "paused",
  "completed",
  "failed",
  "cancelled",
]);
const text = (value: unknown) => (typeof value === "string" ? value : null);
const count = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;

function parseGoal(value: unknown): Goal | null {
  if (
    !isRecord(value) ||
    !text(value.id) ||
    !text(value.session_id) ||
    !STATUSES.has(value.status as string)
  )
    return null;
  return {
    id: value.id as string,
    title: text(value.title) ?? "",
    prompt: text(value.prompt) ?? "",
    status: value.status as GoalStatus,
    sessionId: value.session_id as string,
    profileId: text(value.profile_id) ?? "",
    workspaceRoot: text(value.workspace_root) ?? "",
    maxTurns: count(value.max_turns) ?? 0,
    turnsRun: count(value.turns_run) ?? 0,
    intervalSecs: count(value.interval_secs),
    cronExpr: text(value.cron_expr) || null,
    timezone: text(value.timezone) || null,
    deliveryChannelId: text(value.delivery_channel_id) || null,
    deliveryChatId: text(value.delivery_chat_id) || null,
    lastSummary: text(value.last_summary) || null,
    lastError: text(value.last_error) || null,
    lastRunAt: text(value.last_run_at) || null,
    lastDeliveryStatus: text(value.last_delivery_status) || null,
    lastDeliveryError: text(value.last_delivery_error) || null,
    updatedAt: text(value.updated_at) ?? "",
  };
}

function parseDeliverable(value: unknown): GoalDeliverable | null {
  if (!isRecord(value) || !text(value.handle) || !text(value.filename))
    return null;
  return {
    handle: value.handle as string,
    filename: value.filename as string,
    mimeType: text(value.mime_type) || null,
    sizeBytes: count(value.size_bytes),
  };
}

function parseGoalRun(value: unknown): GoalRun | null {
  if (!isRecord(value) || !text(value.id) || !text(value.goal_id)) return null;
  const rawDeliverables = Array.isArray(value.deliverables)
    ? value.deliverables
    : [];
  return {
    id: value.id as string,
    goalId: value.goal_id as string,
    turnId: text(value.turn_id) ?? "",
    turnNumber: count(value.turn_number) ?? 0,
    status: text(value.status) ?? "failed",
    startedAt: text(value.started_at) ?? "",
    finishedAt: text(value.finished_at) || null,
    summary: text(value.summary) || null,
    outputText: text(value.output_text) || null,
    error: text(value.error) || null,
    deliveryStatus: text(value.delivery_status) || null,
    deliveryError: text(value.delivery_error) || null,
    deliverables: rawDeliverables.flatMap((d) => parseDeliverable(d) ?? []),
  };
}

function oneGoal(value: unknown): Goal {
  const goal = isRecord(value) ? parseGoal(value.goal) : null;
  if (!goal) throw new Error("The server sent a goal this page can't read.");
  return goal;
}

export function createGoalCommands(client: {
  request(
    method: string,
    params: unknown,
    timeoutMs?: number,
  ): Promise<unknown>;
}) {
  return {
    async list(): Promise<Goal[]> {
      const value = await client.request(GOAL_METHODS.LIST, {});
      if (!isRecord(value) || !Array.isArray(value.goals))
        throw new Error("The server sent a goal list this page can't read.");
      return value.goals.flatMap((goal) => parseGoal(goal) ?? []);
    },
    async create(draft: GoalDraft): Promise<Goal> {
      return oneGoal(
        await client.request(GOAL_METHODS.CREATE, {
          title: draft.title,
          prompt: draft.prompt,
          ...(draft.workspaceRoot
            ? { workspace_root: draft.workspaceRoot }
            : {}),
          ...(draft.maxTurns ? { max_turns: draft.maxTurns } : {}),
          ...(draft.intervalSecs ? { interval_secs: draft.intervalSecs } : {}),
          ...(draft.cronExpr ? { cron_expr: draft.cronExpr } : {}),
          ...(draft.timezone ? { timezone: draft.timezone } : {}),
          ...(draft.deliveryChannelId
            ? { delivery_channel_id: draft.deliveryChannelId }
            : {}),
          ...(draft.deliveryChatId
            ? { delivery_chat_id: draft.deliveryChatId }
            : {}),
        }),
      );
    },
    async update(goalId: string, patch: GoalUpdatePatch): Promise<Goal> {
      const body: Record<string, unknown> = { goal_id: goalId };
      if (patch.title !== undefined) body.title = patch.title;
      if (patch.prompt !== undefined) body.prompt = patch.prompt;
      if (patch.status !== undefined) body.status = patch.status;
      if (patch.maxTurns !== undefined) body.max_turns = patch.maxTurns;
      if (patch.intervalSecs !== undefined)
        body.interval_secs = patch.intervalSecs;
      if (patch.cronExpr !== undefined) body.cron_expr = patch.cronExpr;
      if (patch.timezone !== undefined) body.timezone = patch.timezone;
      if (patch.deliveryChannelId !== undefined)
        body.delivery_channel_id = patch.deliveryChannelId;
      if (patch.deliveryChatId !== undefined)
        body.delivery_chat_id = patch.deliveryChatId;
      return oneGoal(await client.request(GOAL_METHODS.UPDATE, body));
    },
    async setStatus(goalId: string, status: GoalStatus) {
      return oneGoal(
        await client.request(GOAL_METHODS.UPDATE, { goal_id: goalId, status }),
      );
    },
    async runNow(goalId: string) {
      return oneGoal(
        // The server answers once the turn has finished.
        await client.request(
          GOAL_METHODS.RUN_NOW,
          { goal_id: goalId },
          600_000,
        ),
      );
    },
    async interruptSession(sessionId: string): Promise<void> {
      await client.request(CORE_UI_METHODS.TURN_INTERRUPT, {
        session_id: sessionId,
      });
    },
    async listRuns(goalId: string, limit = 30): Promise<GoalRun[]> {
      const value = await client.request(GOAL_METHODS.RUNS_LIST, {
        goal_id: goalId,
        limit,
      });
      if (!isRecord(value) || !Array.isArray(value.runs)) return [];
      return value.runs.flatMap((run) => parseGoalRun(run) ?? []);
    },
    async redeliver(
      goalId: string,
      runId?: string,
    ): Promise<{ goal: Goal; run: GoalRun | null }> {
      const value = await client.request(GOAL_METHODS.REDELIVER, {
        goal_id: goalId,
        ...(runId ? { run_id: runId } : {}),
      });
      const goal = oneGoal(value);
      const run = isRecord(value) ? parseGoalRun(value.run) : null;
      return { goal, run };
    },
    async remove(goalId: string): Promise<void> {
      await client.request(GOAL_METHODS.DELETE, { goal_id: goalId });
    },
  };
}

export type GoalCommands = ReturnType<typeof createGoalCommands>;
