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
  | "active"
  | "paused"
  | "waiting_approval"
  | "completed"
  | "failed"
  | "cancelled";

export type GoalTrigger =
  | {
      kind: "mcp_poll";
      connector_id: string;
      tool_name: string;
      arguments?: Record<string, unknown>;
      item_path?: string | null;
      id_field?: string | null;
      match_contains?: string | null;
    }
  | {
      kind: "calendar_upcoming";
      connector_id: string;
      tool_name?: string | null;
      lead_mins?: number;
      calendar_id?: string | null;
    }
  | {
      kind: "im_event";
      channel_id: string;
      chat_id?: string | null;
      on_mention?: boolean;
      keywords?: string[];
    }
  | {
      kind: "webhook";
      secret_hash?: string | null;
      provider?: string | null;
      event_filter?: string[];
    }
  | {
      kind: "run_at";
      at_ms: number;
    };

export interface GoalPendingApproval {
  requestId: string;
  sessionId: string;
  turnId: string;
  toolName: string;
  summary: string;
  input?: unknown;
  suggestedScope: string | null;
  createdAt: string;
}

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
  trigger: GoalTrigger | null;
  lastCheckedAt: string | null;
  deliveryChannelId: string | null;
  deliveryChatId: string | null;
  lastSummary: string | null;
  lastError: string | null;
  lastRunAt: string | null;
  lastDeliveryStatus: string | null;
  lastDeliveryError: string | null;
  pendingApproval: GoalPendingApproval | null;
  updatedAt: string;
  /** Returned once by `goal/create` or `goal/update` when configuring a webhook trigger. */
  webhookPath?: string | null;
  webhookSecret?: string | null;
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
  trigger?: GoalTrigger | undefined;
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
  trigger?: GoalTrigger | null | undefined;
  deliveryChannelId?: string | null | undefined;
  deliveryChatId?: string | null | undefined;
}

const STATUSES = new Set([
  "active",
  "paused",
  "waiting_approval",
  "completed",
  "failed",
  "cancelled",
]);
const text = (value: unknown) => (typeof value === "string" ? value : null);
const count = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;

function parseGoalTrigger(value: unknown): GoalTrigger | null {
  if (!isRecord(value) || typeof value.kind !== "string") return null;
  switch (value.kind) {
    case "mcp_poll": {
      const connectorId = text(value.connector_id);
      const toolName = text(value.tool_name);
      if (!connectorId || !toolName) return null;
      const itemPath = text(value.item_path);
      const idField = text(value.id_field);
      const matchContains = text(value.match_contains);
      return {
        kind: "mcp_poll",
        connector_id: connectorId,
        tool_name: toolName,
        ...(isRecord(value.arguments) ? { arguments: value.arguments } : {}),
        ...(itemPath ? { item_path: itemPath } : {}),
        ...(idField ? { id_field: idField } : {}),
        ...(matchContains ? { match_contains: matchContains } : {}),
      };
    }
    case "calendar_upcoming": {
      const connectorId = text(value.connector_id);
      if (!connectorId) return null;
      const toolName = text(value.tool_name);
      const leadMins = count(value.lead_mins);
      const calendarId = text(value.calendar_id);
      return {
        kind: "calendar_upcoming",
        connector_id: connectorId,
        ...(toolName ? { tool_name: toolName } : {}),
        ...(leadMins !== null ? { lead_mins: leadMins } : {}),
        ...(calendarId ? { calendar_id: calendarId } : {}),
      };
    }
    case "im_event": {
      const channelId = text(value.channel_id);
      if (!channelId) return null;
      const chatId = text(value.chat_id);
      return {
        kind: "im_event",
        channel_id: channelId,
        ...(chatId ? { chat_id: chatId } : {}),
        ...(typeof value.on_mention === "boolean"
          ? { on_mention: value.on_mention }
          : {}),
        ...(Array.isArray(value.keywords)
          ? {
              keywords: value.keywords.filter(
                (k): k is string => typeof k === "string",
              ),
            }
          : {}),
      };
    }
    case "webhook": {
      const secretHash = text(value.secret_hash);
      const provider = text(value.provider);
      return {
        kind: "webhook",
        ...(secretHash ? { secret_hash: secretHash } : {}),
        ...(provider ? { provider } : {}),
        ...(Array.isArray(value.event_filter)
          ? {
              event_filter: value.event_filter.filter(
                (k): k is string => typeof k === "string",
              ),
            }
          : {}),
      };
    }
    case "run_at":
      if (typeof value.at_ms !== "number" || !Number.isFinite(value.at_ms))
        return null;
      return { kind: "run_at", at_ms: value.at_ms };
    default:
      return null;
  }
}

function parsePendingApproval(value: unknown): GoalPendingApproval | null {
  if (!isRecord(value) || !text(value.request_id) || !text(value.tool_name))
    return null;
  return {
    requestId: value.request_id as string,
    sessionId: text(value.session_id) ?? "",
    turnId: text(value.turn_id) ?? "",
    toolName: value.tool_name as string,
    summary: text(value.summary) ?? (value.tool_name as string),
    ...(value.input !== undefined ? { input: value.input } : {}),
    suggestedScope: text(value.suggested_scope) || null,
    createdAt: text(value.created_at) ?? "",
  };
}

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
    trigger: parseGoalTrigger(value.trigger),
    lastCheckedAt: text(value.last_checked_at) || null,
    deliveryChannelId: text(value.delivery_channel_id) || null,
    deliveryChatId: text(value.delivery_chat_id) || null,
    lastSummary: text(value.last_summary) || null,
    lastError: text(value.last_error) || null,
    lastRunAt: text(value.last_run_at) || null,
    lastDeliveryStatus: text(value.last_delivery_status) || null,
    lastDeliveryError: text(value.last_delivery_error) || null,
    pendingApproval: parsePendingApproval(value.pending_approval),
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
  if (isRecord(value)) {
    const webhookPath = text(value.webhook_path);
    const webhookSecret = text(value.webhook_secret);
    if (webhookPath) goal.webhookPath = webhookPath;
    if (webhookSecret) goal.webhookSecret = webhookSecret;
  }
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
          ...(draft.trigger ? { trigger: draft.trigger } : {}),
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
      if (patch.trigger !== undefined) body.trigger = patch.trigger;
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
    async respondApproval(
      sessionId: string,
      requestId: string,
      decision: "allow_once" | "allow_session" | "deny",
      scope?: string | null,
    ): Promise<void> {
      await client.request(CORE_UI_METHODS.APPROVAL_RESPOND, {
        session_id: sessionId,
        request_id: requestId,
        decision,
        ...(scope ? { scope } : {}),
      });
    },
    async listMcpConnectors(): Promise<
      { id: string; name: string; status: string; enabled: boolean; tools: string[] }[]
    > {
      try {
        const value = await client.request("mcp/status/list", {
          include_disabled: true,
        });
        if (!isRecord(value) || !Array.isArray(value.connectors)) return [];
        const out: {
          id: string;
          name: string;
          status: string;
          enabled: boolean;
          tools: string[];
        }[] = [];
        for (const row of value.connectors) {
          if (!isRecord(row) || !isRecord(row.connector)) continue;
          const c = row.connector;
          if (typeof c.id !== "string" || !c.id) continue;
          const enabled = c.enabled !== false;
          const rawState =
            typeof row.state === "string"
              ? row.state
              : enabled
                ? "disconnected"
                : "disabled";
          const tools = Array.isArray(row.tools)
            ? row.tools.flatMap((t) =>
                isRecord(t) && typeof t.name === "string"
                  ? [t.name]
                  : typeof t === "string"
                    ? [t]
                    : [],
              )
            : [];
          out.push({
            id: c.id,
            name: typeof c.name === "string" && c.name ? c.name : c.id,
            status: rawState,
            enabled,
            tools,
          });
        }
        return out;
      } catch {
        return [];
      }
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
