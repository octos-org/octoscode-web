import { isRecord } from "./rpc.ts";

/**
 * Octos 3.0 goals (`goals.v1`): a prompt Octos keeps working on in its own
 * session, one turn at a time — back to back, every N seconds, or on a cron
 * schedule — until it reports the goal done or reaches its turn limit.
 */
export const GOAL_METHODS = {
  LIST: "goal/list",
  CREATE: "goal/create",
  UPDATE: "goal/update",
  RUN_NOW: "goal/run_now",
  DELETE: "goal/delete",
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
  deliveryChannelId: string | null;
  deliveryChatId: string | null;
  lastSummary: string | null;
  lastError: string | null;
  updatedAt: string;
}

export interface GoalDraft {
  title: string;
  prompt: string;
  workspaceRoot?: string | undefined;
  maxTurns?: number | undefined;
  intervalSecs?: number | undefined;
  cronExpr?: string | undefined;
  deliveryChannelId?: string | undefined;
  deliveryChatId?: string | undefined;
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
    deliveryChannelId: text(value.delivery_channel_id) || null,
    deliveryChatId: text(value.delivery_chat_id) || null,
    lastSummary: text(value.last_summary) || null,
    lastError: text(value.last_error) || null,
    updatedAt: text(value.updated_at) ?? "",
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
          ...(draft.deliveryChannelId
            ? { delivery_channel_id: draft.deliveryChannelId }
            : {}),
          ...(draft.deliveryChatId
            ? { delivery_chat_id: draft.deliveryChatId }
            : {}),
        }),
      );
    },
    async setStatus(goalId: string, status: "active" | "paused") {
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
    async remove(goalId: string): Promise<void> {
      await client.request(GOAL_METHODS.DELETE, { goal_id: goalId });
    },
  };
}

export type GoalCommands = ReturnType<typeof createGoalCommands>;
