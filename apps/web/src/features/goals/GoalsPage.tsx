import type {
  Goal,
  GoalCommands,
  GoalRun,
  GoalStatus,
  GoalTrigger,
} from "@octos-org/octospace-client/goals";
import type {
  ImChannelCommands,
  ImChannelView,
  ImProvider,
} from "@octos-org/octospace-client/im-channels";
import { CORE_UI_METHODS } from "@octos-org/octospace-client/protocol";
import {
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  buildCronFromForm,
  computeGoalNextRun,
  computeNextCronRuns,
  detectBrowserTimezone,
  formatDurationMs,
  formatLocalDateTime,
  formatRelativeCountdown,
  formatScheduleHuman,
  GOAL_TEMPLATES,
  type GoalTemplate,
  humanizeToolName,
  pad2,
  parseCronToForm,
  parseNaturalSchedule,
  type RecurringFrequency,
  shortTzLabel,
  stripMarkdownPreview,
  type TaskKind,
  timezoneOptionsFor,
  validateFiveFieldCron,
} from "./goal-schedule.ts";
import {
  OCTO_APPS,
  type OctoAppConnectorInfo,
} from "../octo-apps/catalog.ts";
import { OctoAppsGallery } from "../octo-apps/OctoAppsGallery.tsx";
import styles from "./GoalsPage.module.css";

export interface GoalsNotificationEvent {
  method: string;
  params?: unknown;
}

export interface GoalsNotificationClient {
  subscribeNotifications(
    listener: (event: GoalsNotificationEvent) => void,
  ): () => void;
}

interface McpConnectorChoice extends OctoAppConnectorInfo {}

export interface GoalsPageProps {
  commands: Promise<GoalCommands> | GoalCommands;
  imCommands?: Promise<ImChannelCommands> | ImChannelCommands | null;
  client?: GoalsNotificationClient | null;
  language?: "en" | "zh";
  workspaceRoot: string | null;
  workspaceName?: string;
  onOpenSession: (goal: Goal) => void;
  onCreated?: () => void;
  onBack?: () => void;
  onOpenImSettings?: () => void;
  onOpenConnectors?: () => void;
}

type FilterTab = "all" | "active" | "paused" | "completed" | "failed";

interface LiveStep {
  id: string;
  toolName: string;
  label: string;
  detail: string;
  status: "running" | "done" | "error";
  startedAt: number;
  finishedAt?: number;
}

interface LiveExecutionState {
  startedAt: number;
  turnId: string | null;
  steps: LiveStep[];
  streamText: string;
}

type TriggerKindChoice =
  | "calendar_upcoming"
  | "mcp_poll"
  | "im_event"
  | "webhook"
  | "run_at";

interface EditorDraft {
  title: string;
  prompt: string;
  taskKind: TaskKind;
  frequency: RecurringFrequency;
  time: string;
  weekdays: number[];
  intervalValue: number;
  intervalUnit: "minutes" | "hours";
  customCron: string;
  timezone: string;
  triggerKind: TriggerKindChoice;
  triggerConnectorId: string;
  triggerToolName: string;
  triggerArgsJson: string;
  triggerMatchContains: string;
  triggerLeadMins: number;
  triggerPollMins: number;
  triggerImChannelId: string;
  triggerImOnMention: boolean;
  triggerImKeywords: string;
  triggerWebhookProvider: string;
  triggerWebhookEvents: string;
  triggerRunAtLocal: string;
  deliverToIm: boolean;
  deliveryChannelId: string;
  deliveryChatId: string;
  maxTurns: number;
}

const TEMPLATE_EXPANDED_KEY = "octospace.goals.templatesExpanded";
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
const WEEKDAY_LABELS_ZH: Record<number, string> = {
  1: "一",
  2: "二",
  3: "三",
  4: "四",
  5: "五",
  6: "六",
  0: "日",
};
const WEEKDAY_LABELS_EN: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
  0: "Sun",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isChannelOnline(channel: ImChannelView): boolean {
  if (!channel.enabled) return false;
  const state = (channel.stats.connection_state ?? "").toLowerCase();
  return (
    channel.stats.polling_active ||
    state === "connected" ||
    state === "polling" ||
    state === "online" ||
    state === "ready"
  );
}

function providerShortName(provider: ImProvider, zh: boolean): string {
  switch (provider) {
    case "telegram":
      return "Telegram";
    case "feishu":
      return zh ? "飞书" : "Feishu";
    case "wechat":
      return zh ? "微信" : "WeChat";
    case "wecom":
      return zh ? "企微" : "WeCom";
    case "slack":
      return "Slack";
  }
}

function formatBytes(size: number | null): string {
  if (size == null || !Number.isFinite(size)) return "";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function cleanWorkspaceLabel(
  workspaceName: string | undefined,
  workspaceRoot: string | null,
  zh: boolean,
): string {
  if (workspaceName && workspaceName.trim()) return workspaceName.trim();
  if (workspaceRoot && workspaceRoot.trim()) {
    const clean = workspaceRoot.replace(/\/+$/, "");
    const seg = clean.split("/").pop();
    if (seg) return seg;
  }
  return zh ? "默认工作区" : "Default workspace";
}

function extractToolDetail(args: unknown): string {
  if (!isRecord(args)) return "";
  for (const key of [
    "query",
    "q",
    "url",
    "path",
    "filename",
    "command",
    "title",
  ]) {
    const val = args[key];
    if (typeof val === "string" && val.trim()) {
      const compact = val.trim().replace(/\s+/g, " ");
      return compact.length > 56 ? `${compact.slice(0, 56)}…` : compact;
    }
  }
  return "";
}

function hasGoalAttention(goal: Goal): boolean {
  return (
    goal.status === "waiting_approval" ||
    goal.status === "failed" ||
    goal.lastDeliveryStatus === "failed"
  );
}

function isDeliveredStatus(status: string | null | undefined): boolean {
  return status === "delivered" || status === "sent";
}

function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const mo = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  const h = pad2(d.getHours());
  const mi = pad2(d.getMinutes());
  return `${y}-${mo}-${day}T${h}:${mi}`;
}

function convertUtcTimeToTimezone(timeHm: string, targetTz: string): string {
  const [hRaw = "9", mRaw = "0"] = timeHm.split(":");
  const utcH = Number.parseInt(hRaw, 10);
  const utcM = Number.parseInt(mRaw, 10);
  if (!Number.isInteger(utcH) || !Number.isInteger(utcM)) return timeHm;
  const now = new Date();
  const refUtc = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      utcH,
      utcM,
      0,
    ),
  );
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: targetTz,
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23",
    }).formatToParts(refUtc);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? utcH) % 24;
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? utcM);
    return `${pad2(h)}:${pad2(m)}`;
  } catch {
    return timeHm;
  }
}

function defaultEditorDraft(
  channels: readonly ImChannelView[],
  defaultTz: string,
): EditorDraft {
  const preferredChannel =
    channels.find((c) => isChannelOnline(c)) ??
    channels.find((c) => c.enabled) ??
    null;
  return {
    title: "",
    prompt: "",
    taskKind: "recurring",
    frequency: "daily",
    time: "09:00",
    weekdays: [1, 3, 5],
    intervalValue: 2,
    intervalUnit: "hours",
    customCron: "0 9 * * *",
    timezone: defaultTz,
    triggerKind: "calendar_upcoming",
    triggerConnectorId: "",
    triggerToolName: "",
    triggerArgsJson: "{}",
    triggerMatchContains: "",
    triggerLeadMins: 15,
    triggerPollMins: 5,
    triggerImChannelId: preferredChannel?.id ?? "",
    triggerImOnMention: true,
    triggerImKeywords: "",
    triggerWebhookProvider: "generic",
    triggerWebhookEvents: "",
    triggerRunAtLocal: toDatetimeLocalValue(Date.now() + 3600_000),
    deliverToIm: preferredChannel !== null,
    deliveryChannelId: preferredChannel?.id ?? "",
    deliveryChatId: preferredChannel?.recent_chats?.[0]?.chat_id ?? "",
    maxTurns: 365,
  };
}

function draftFromGoal(goal: Goal, defaultTz: string): EditorDraft {
  const hasTrigger = Boolean(goal.trigger);
  const isRecurring = !hasTrigger && Boolean(goal.cronExpr || goal.intervalSecs);
  let frequency: RecurringFrequency = "daily";
  let time = "09:00";
  let weekdays: number[] = [1, 3, 5];
  let intervalValue = 2;
  let intervalUnit: "minutes" | "hours" = "hours";
  let customCron = goal.cronExpr ?? "0 9 * * *";

  if (goal.cronExpr) {
    const parsed = parseCronToForm(goal.cronExpr);
    frequency = parsed.frequency;
    time = parsed.time;
    weekdays = parsed.weekdays;
    customCron = goal.cronExpr;
  } else if (goal.intervalSecs && !hasTrigger) {
    frequency = "interval";
    if (goal.intervalSecs >= 3600 && goal.intervalSecs % 3600 === 0) {
      intervalValue = goal.intervalSecs / 3600;
      intervalUnit = "hours";
    } else {
      intervalValue = Math.max(1, Math.round(goal.intervalSecs / 60));
      intervalUnit = "minutes";
    }
  }

  const tr = goal.trigger;
  const triggerKind: TriggerKindChoice = tr ? tr.kind : "calendar_upcoming";
  const triggerConnectorId =
    tr && (tr.kind === "mcp_poll" || tr.kind === "calendar_upcoming")
      ? tr.connector_id
      : "";
  const triggerToolName =
    tr && tr.kind === "mcp_poll"
      ? tr.tool_name
      : tr && tr.kind === "calendar_upcoming"
        ? (tr.tool_name ?? "")
        : "";
  const triggerArgsJson =
    tr && tr.kind === "mcp_poll" && tr.arguments
      ? JSON.stringify(tr.arguments, null, 2)
      : "{}";
  const triggerMatchContains =
    tr && tr.kind === "mcp_poll" ? (tr.match_contains ?? "") : "";
  const triggerLeadMins =
    tr && tr.kind === "calendar_upcoming" ? (tr.lead_mins ?? 15) : 15;
  const triggerPollMins =
    hasTrigger && goal.intervalSecs
      ? Math.max(1, Math.round(goal.intervalSecs / 60))
      : triggerKind === "calendar_upcoming"
        ? 3
        : 5;
  const triggerImChannelId =
    tr && tr.kind === "im_event"
      ? tr.channel_id
      : (goal.deliveryChannelId ?? "");
  const triggerImOnMention =
    tr && tr.kind === "im_event" ? Boolean(tr.on_mention) : true;
  const triggerImKeywords =
    tr && tr.kind === "im_event" ? (tr.keywords ?? []).join(", ") : "";
  const triggerWebhookProvider =
    tr && tr.kind === "webhook" ? (tr.provider ?? "generic") : "generic";
  const triggerWebhookEvents =
    tr && tr.kind === "webhook" ? (tr.event_filter ?? []).join(", ") : "";
  const triggerRunAtLocal =
    tr && tr.kind === "run_at"
      ? toDatetimeLocalValue(tr.at_ms)
      : toDatetimeLocalValue(Date.now() + 3600_000);

  return {
    title: goal.title,
    prompt: goal.prompt,
    taskKind: hasTrigger ? "trigger" : isRecurring ? "recurring" : "until-done",
    frequency,
    time,
    weekdays,
    intervalValue,
    intervalUnit,
    customCron,
    timezone: goal.timezone ?? (goal.cronExpr ? "UTC" : defaultTz),
    triggerKind,
    triggerConnectorId,
    triggerToolName,
    triggerArgsJson,
    triggerMatchContains,
    triggerLeadMins,
    triggerPollMins,
    triggerImChannelId,
    triggerImOnMention,
    triggerImKeywords,
    triggerWebhookProvider,
    triggerWebhookEvents,
    triggerRunAtLocal,
    deliverToIm: Boolean(goal.deliveryChannelId),
    deliveryChannelId: goal.deliveryChannelId ?? "",
    deliveryChatId: goal.deliveryChatId ?? "",
    maxTurns: goal.maxTurns || (isRecurring || hasTrigger ? 365 : 6),
  };
}

function draftFromTemplate(
  tpl: GoalTemplate,
  channels: readonly ImChannelView[],
  defaultTz: string,
  zh: boolean,
): EditorDraft {
  const base = defaultEditorDraft(channels, defaultTz);
  return {
    ...base,
    title: zh ? tpl.nameZh : tpl.nameEn,
    prompt: zh ? tpl.promptZh : tpl.promptEn,
    taskKind: "recurring",
    frequency: tpl.frequency,
    time: tpl.time,
    weekdays: tpl.weekdays ? [...tpl.weekdays] : [1, 3, 5],
    intervalValue: tpl.intervalValue ?? 2,
    intervalUnit: tpl.intervalUnit ?? "hours",
    customCron: buildCronFromForm(
      tpl.frequency === "interval" ? "daily" : tpl.frequency,
      tpl.time,
      tpl.weekdays ?? [1],
      "0 9 * * *",
    ),
    maxTurns: 365,
  };
}

function draftSignature(draft: EditorDraft): string {
  return JSON.stringify(draft);
}

/* Monochrome linear SVG icon primitives */
function TemplateIcon({
  kind,
  size = 15,
}: {
  kind: GoalTemplate["icon"];
  size?: number;
}) {
  switch (kind) {
    case "news":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="3"
            y="4"
            width="14"
            height="12"
            rx="2"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M6.5 8h7M6.5 11.5h4.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case "trend":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3.5 14l4.2-4.2 3 2.8L16.5 6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 6h4v4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "doc":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M6 3.5h5.5L15 7v9.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M7.5 10.5h5M7.5 13.5h3.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case "radar":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="10"
            cy="10"
            r="6.5"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <circle
            cx="10"
            cy="10"
            r="3"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M10 10l4.3-4.3"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

function ImProviderBadgeIcon({ provider }: { provider: ImProvider }) {
  const cls =
    provider === "telegram"
      ? styles.imTg
      : provider === "feishu"
        ? styles.imFs
        : provider === "wechat" || provider === "wecom"
          ? styles.imWx
          : styles.imOther;

  return (
    <span className={`${styles.imIcon} ${cls}`} aria-hidden="true">
      {provider === "telegram" ? (
        <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
          <path
            d="M14.2 2.4 2.1 7.1c-.8.3-.8 1.4 0 1.7l2.9 1 1.1 3.4c.2.6 1 .7 1.4.2l1.6-1.9 3 2.2c.6.4 1.4.1 1.6-.6l1.8-9.5c.1-.8-.6-1.4-1.3-1.2Z"
            fill="currentColor"
          />
        </svg>
      ) : provider === "feishu" ? (
        <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
          <path
            d="M3.2 4.2 9.4 7l3.6-3.2c-.3 3.7-2.2 6.8-5.9 8.7L3.2 4.2Z"
            fill="currentColor"
          />
        </svg>
      ) : provider === "wechat" || provider === "wecom" ? (
        <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
          <path
            d="M6.4 3.2C3.8 3.2 1.8 5 1.8 7.2c0 1.2.6 2.3 1.7 3l-.4 1.6 1.7-.9c.5.1 1 .2 1.6.2 2.6 0 4.6-1.8 4.6-4s-2-3.9-4.6-3.9Z"
            fill="currentColor"
          />
          <circle
            cx="11.4"
            cy="10.2"
            r="2.7"
            fill="currentColor"
            opacity="0.88"
          />
        </svg>
      ) : (
        <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
          <circle cx="8" cy="8" r="5" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      )}
    </span>
  );
}

function focusTrapKeyDown(
  event: ReactKeyboardEvent<HTMLDivElement>,
  container: HTMLDivElement | null,
) {
  if (event.key !== "Tab" || !container) return;
  const focusables = Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null);
  if (focusables.length === 0) return;
  const first = focusables[0]!;
  const last = focusables[focusables.length - 1]!;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function GoalsPage({
  commands,
  imCommands = null,
  client = null,
  language = "zh",
  workspaceRoot,
  workspaceName,
  onOpenSession,
  onCreated,
  onBack,
  onOpenImSettings,
  onOpenConnectors,
}: GoalsPageProps) {
  const zh = language === "zh";
  const browserTz = useMemo(() => detectBrowserTimezone(), []);

  const [goals, setGoals] = useState<Goal[]>([]);
  const [channels, setChannels] = useState<ImChannelView[]>([]);
  const [mcpConnectors, setMcpConnectors] = useState<McpConnectorChoice[]>([]);
  const [pageView, setPageView] = useState<"tasks" | "apps">("tasks");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [createdWebhook, setCreatedWebhook] = useState<{
    title: string;
    url: string;
  } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [resolvingApprovalId, setResolvingApprovalId] = useState<string | null>(
    null,
  );

  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [templatesExpanded, setTemplatesExpanded] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(TEMPLATE_EXPANDED_KEY) === "1";
    } catch {
      return false;
    }
  });

  // Live ticker for countdowns and elapsed running seconds
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyGoalIds, setBusyGoalIds] = useState<Set<string>>(() => new Set());
  const [liveRuns, setLiveRuns] = useState<Record<string, LiveExecutionState>>(
    {},
  );
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Create / Edit drawer state
  const [editorMode, setEditorMode] = useState<"closed" | "create" | "edit">(
    "closed",
  );
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [draft, setDraft] = useState<EditorDraft>(() =>
    defaultEditorDraft([], browserTz),
  );
  const [initialDraftSig, setInitialDraftSig] = useState("");
  const [editorSaving, setEditorSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [nlInput, setNlInput] = useState("");
  const [nlMatchedNotes, setNlMatchedNotes] = useState<string[]>([]);
  const [nlUndoDraft, setNlUndoDraft] = useState<EditorDraft | null>(null);
  const [testPushBusy, setTestPushBusy] = useState(false);
  const [testPushStatus, setTestPushStatus] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);
  const editorDrawerRef = useRef<HTMLDivElement | null>(null);

  // Run History drawer state
  const [historyGoalId, setHistoryGoalId] = useState<string | null>(null);
  const [runs, setRuns] = useState<GoalRun[]>([]);
  const [runsLoading, setRunsLoading] = useState(false);
  const [runsError, setRunsError] = useState<string | null>(null);
  const [expandedRunIds, setExpandedRunIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [redeliveringRunId, setRedeliveringRunId] = useState<string | null>(
    null,
  );
  const historyDrawerRef = useRef<HTMLDivElement | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null)
      window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null)
        window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Auto-revert delete confirmation after 4 seconds
  useEffect(() => {
    if (!pendingDeleteId) return;
    const timer = window.setTimeout(() => setPendingDeleteId(null), 4000);
    return () => window.clearTimeout(timer);
  }, [pendingDeleteId]);

  // Persist template strip preference
  useEffect(() => {
    try {
      window.localStorage.setItem(
        TEMPLATE_EXPANDED_KEY,
        templatesExpanded ? "1" : "0",
      );
    } catch {
      // ignore storage errors
    }
  }, [templatesExpanded]);

  // Tick every 1s when any goal is running, otherwise every 30s for countdowns
  const hasRunningGoal = Object.keys(liveRuns).length > 0;
  useEffect(() => {
    const interval = window.setInterval(
      () => setNowMs(Date.now()),
      hasRunningGoal ? 1000 : 30_000,
    );
    return () => window.clearInterval(interval);
  }, [hasRunningGoal]);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const [goalApi, imApi] = await Promise.all([
          Promise.resolve(commands),
          imCommands
            ? Promise.resolve(imCommands).catch(() => null)
            : Promise.resolve(null),
        ]);
        const [loadedGoals, loadedChannels, loadedMcp] = await Promise.all([
          goalApi.list(),
          imApi ? imApi.list().catch(() => []) : Promise.resolve([]),
          goalApi.listMcpConnectors
            ? goalApi.listMcpConnectors().catch(() => [])
            : Promise.resolve([]),
        ]);
        setGoals(loadedGoals);
        setChannels(loadedChannels);
        setMcpConnectors(loadedMcp);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : zh
              ? "加载定时任务失败。"
              : "Failed to load automations.",
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [commands, imCommands, zh],
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const loadRunsForGoal = useCallback(
    async (goalId: string, preserveExpansion = false) => {
      setRunsLoading(true);
      setRunsError(null);
      try {
        const goalApi = await commands;
        const loaded = await goalApi.listRuns(goalId, 30);
        setRuns(loaded);
        if (!preserveExpansion) {
          setExpandedRunIds(
            loaded[0] ? new Set([loaded[0].id]) : new Set<string>(),
          );
        }
      } catch (err) {
        setRunsError(
          err instanceof Error
            ? err.message
            : zh
              ? "加载执行历史失败。"
              : "Failed to load run history.",
        );
      } finally {
        setRunsLoading(false);
      }
    },
    [commands, zh],
  );

  useEffect(() => {
    if (!historyGoalId) return;
    void loadRunsForGoal(historyGoalId, false);
  }, [historyGoalId, loadRunsForGoal]);

  // Keep a ref of sessionId -> goalId for OUP notification routing
  const sessionToGoalRef = useRef<Map<string, string>>(new Map());
  useEffect(() => {
    const map = new Map<string, string>();
    for (const g of goals) {
      map.set(g.sessionId, g.id);
    }
    sessionToGoalRef.current = map;
  }, [goals]);

  const historyGoalIdRef = useRef<string | null>(null);
  useEffect(() => {
    historyGoalIdRef.current = historyGoalId;
  }, [historyGoalId]);

  // Subscribe to real-time OUP session notifications for live steps, streaming preview, approvals & completion
  useEffect(() => {
    if (!client) return;
    return client.subscribeNotifications((event) => {
      const params = isRecord(event.params) ? event.params : null;
      if (!params) return;
      if (event.method === "goal/updated") {
        void loadAll(true);
        const updatedGoalId = isRecord(params.goal)
          ? typeof params.goal.id === "string"
            ? params.goal.id
            : null
          : typeof params.goal_id === "string"
            ? params.goal_id
            : null;
        if (updatedGoalId && historyGoalIdRef.current === updatedGoalId) {
          void loadRunsForGoal(updatedGoalId, true);
        }
        return;
      }
      const sessionId =
        typeof params.session_id === "string" ? params.session_id : null;
      if (!sessionId) return;
      const goalId = sessionToGoalRef.current.get(sessionId);
      if (!goalId) return;

      if (
        event.method === CORE_UI_METHODS.APPROVAL_REQUESTED ||
        event.method === CORE_UI_METHODS.APPROVAL_DECIDED ||
        event.method === CORE_UI_METHODS.APPROVAL_CANCELLED
      ) {
        void loadAll(true);
        return;
      }

      if (event.method === CORE_UI_METHODS.TURN_STARTED) {
        const turnId =
          typeof params.turn_id === "string" ? params.turn_id : null;
        setLiveRuns((prev) => ({
          ...prev,
          [goalId]: {
            startedAt: prev[goalId]?.startedAt ?? Date.now(),
            turnId,
            steps: [],
            streamText: "",
          },
        }));
      } else if (event.method === CORE_UI_METHODS.TOOL_STARTED) {
        const toolName =
          typeof params.tool_name === "string" ? params.tool_name : "tool";
        const callId =
          typeof params.call_id === "string"
            ? params.call_id
            : typeof params.tool_call_id === "string"
              ? params.tool_call_id
              : `${toolName}-${Date.now()}`;
        const detail = extractToolDetail(params.arguments);
        setLiveRuns((prev) => {
          const cur = prev[goalId] ?? {
            startedAt: Date.now(),
            turnId: null,
            steps: [],
            streamText: "",
          };
          const existingIdx = cur.steps.findIndex((s) => s.id === callId);
          const nextStep: LiveStep = {
            id: callId,
            toolName,
            label: humanizeToolName(toolName, zh),
            detail,
            status: "running",
            startedAt: Date.now(),
          };
          const steps =
            existingIdx >= 0
              ? cur.steps.map((s, idx) => (idx === existingIdx ? nextStep : s))
              : [...cur.steps, nextStep];
          return { ...prev, [goalId]: { ...cur, steps } };
        });
      } else if (event.method === CORE_UI_METHODS.TOOL_COMPLETED) {
        const toolName =
          typeof params.tool_name === "string" ? params.tool_name : "tool";
        const callId =
          typeof params.call_id === "string"
            ? params.call_id
            : typeof params.tool_call_id === "string"
              ? params.tool_call_id
              : null;
        const failed =
          params.success === false ||
          params.ok === false ||
          params.is_error === true;
        setLiveRuns((prev) => {
          const cur = prev[goalId];
          if (!cur) return prev;
          let matched = false;
          const steps = cur.steps.map((s) => {
            if (
              (callId && s.id === callId) ||
              (!callId &&
                !matched &&
                s.toolName === toolName &&
                s.status === "running")
            ) {
              matched = true;
              return {
                ...s,
                status: failed ? ("error" as const) : ("done" as const),
                finishedAt: Date.now(),
              };
            }
            return s;
          });
          return { ...prev, [goalId]: { ...cur, steps } };
        });
      } else if (event.method === CORE_UI_METHODS.MESSAGE_DELTA) {
        const text = typeof params.text === "string" ? params.text : "";
        if (!text) return;
        setLiveRuns((prev) => {
          const cur = prev[goalId] ?? {
            startedAt: Date.now(),
            turnId: null,
            steps: [],
            streamText: "",
          };
          return {
            ...prev,
            [goalId]: {
              ...cur,
              streamText: `${cur.streamText}${text}`.slice(-2400),
            },
          };
        });
      } else if (
        event.method === CORE_UI_METHODS.TURN_COMPLETED ||
        event.method === CORE_UI_METHODS.TURN_ERROR ||
        event.method === "goal/updated"
      ) {
        if (event.method !== "goal/updated") {
          setLiveRuns((prev) => {
            if (!(goalId in prev)) return prev;
            const next = { ...prev };
            delete next[goalId];
            return next;
          });
        }
        void loadAll(true);
        if (historyGoalIdRef.current === goalId) {
          void loadRunsForGoal(goalId, true);
        }
      }
    });
  }, [client, loadAll, loadRunsForGoal, zh]);

  const channelById = useMemo(() => {
    const map = new Map<string, ImChannelView>();
    for (const ch of channels) map.set(ch.id, ch);
    return map;
  }, [channels]);

  const onlineChannels = useMemo(
    () => channels.filter((ch) => isChannelOnline(ch)),
    [channels],
  );

  const resolveRecipientLabel = useCallback(
    (channelId: string | null, chatId: string | null): string => {
      if (!channelId) return "";
      const ch = channelById.get(channelId);
      const baseName = ch ? ch.name : channelId.slice(0, 12);
      if (!chatId) return baseName;
      const chat = ch?.recent_chats?.find((c) => c.chat_id === chatId);
      const chatLabel =
        chat?.title ||
        chat?.last_sender_name ||
        (chatId.length > 14 ? `${chatId.slice(0, 12)}…` : chatId);
      return `${baseName} · ${chatLabel}`;
    },
    [channelById],
  );

  // Reactive KPI stats
  const nowDate = useMemo(() => new Date(nowMs), [nowMs]);
  const kpiStats = useMemo(() => {
    const activeGoals = goals.filter((g) => g.status === "active");
    const pausedCount = goals.filter((g) => g.status === "paused").length;
    const runningCount = Object.keys(liveRuns).length;

    let earliest: { goal: Goal; at: Date } | null = null;
    for (const g of activeGoals) {
      const next = computeGoalNextRun(g, nowDate);
      if (next && (!earliest || next.getTime() < earliest.at.getTime())) {
        earliest = { goal: g, at: next };
      }
    }

    const cutoff24h = nowMs - 86_400_000;
    let recentCount = 0;
    let recentAttention = 0;
    for (const g of goals) {
      const ts = g.lastRunAt ? Date.parse(g.lastRunAt) : NaN;
      if (Number.isFinite(ts) && ts >= cutoff24h) {
        recentCount += 1;
        if (hasGoalAttention(g)) recentAttention += 1;
      }
    }
    const attentionTotal = goals.filter(hasGoalAttention).length;

    return {
      activeCount: activeGoals.length,
      pausedCount,
      runningCount,
      earliest,
      recentCount,
      recentAttention,
      attentionTotal,
    };
  }, [goals, liveRuns, nowDate, nowMs]);

  const tabCounts = useMemo(
    () => ({
      all: goals.length,
      active: goals.filter((g) => g.status === "active").length,
      paused: goals.filter((g) => g.status === "paused").length,
      completed: goals.filter(
        (g) => g.status === "completed" || g.status === "cancelled",
      ).length,
      failed: goals.filter(hasGoalAttention).length,
    }),
    [goals],
  );

  const visibleGoals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return goals.filter((goal) => {
      if (filterTab === "active" && goal.status !== "active") return false;
      if (filterTab === "paused" && goal.status !== "paused") return false;
      if (
        filterTab === "completed" &&
        goal.status !== "completed" &&
        goal.status !== "cancelled"
      ) {
        return false;
      }
      if (filterTab === "failed" && !hasGoalAttention(goal)) return false;
      if (!q) return true;
      const schedule = formatScheduleHuman(
        goal.cronExpr,
        goal.intervalSecs,
        goal.timezone,
        zh,
      ).toLowerCase();
      const recipient = resolveRecipientLabel(
        goal.deliveryChannelId,
        goal.deliveryChatId,
      ).toLowerCase();
      return (
        goal.title.toLowerCase().includes(q) ||
        goal.prompt.toLowerCase().includes(q) ||
        schedule.includes(q) ||
        recipient.includes(q)
      );
    });
  }, [filterTab, goals, resolveRecipientLabel, searchQuery, zh]);

  const setGoalBusy = useCallback((goalId: string, busy: boolean) => {
    setBusyGoalIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(goalId);
      else next.delete(goalId);
      return next;
    });
  }, []);

  const replaceGoal = useCallback((updated: Goal) => {
    setGoals((prev) => {
      const exists = prev.some((g) => g.id === updated.id);
      if (!exists) return [updated, ...prev];
      return prev.map((g) => (g.id === updated.id ? updated : g));
    });
  }, []);

  const handleToggleSwitch = async (goal: Goal) => {
    if (busyGoalIds.has(goal.id)) return;
    const isRunning = Boolean(liveRuns[goal.id]);
    const nextStatus: GoalStatus =
      goal.status === "active" ? "paused" : "active";
    setGoalBusy(goal.id, true);
    setError(null);
    try {
      const goalApi = await commands;
      const updated = await goalApi.setStatus(goal.id, nextStatus);
      replaceGoal(updated);
      if (nextStatus === "paused" && isRunning) {
        showToast(
          zh
            ? "已暂停后续定时触发，当前正在执行的轮次不受影响。"
            : "Future schedules paused. The currently running turn will finish.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setGoalBusy(goal.id, false);
    }
  };

  const handleRunNow = async (goal: Goal) => {
    if (busyGoalIds.has(goal.id) || liveRuns[goal.id]) return;
    setGoalBusy(goal.id, true);
    setError(null);
    setLiveRuns((prev) => ({
      ...prev,
      [goal.id]: {
        startedAt: Date.now(),
        turnId: null,
        steps: [],
        streamText: "",
      },
    }));
    try {
      const goalApi = await commands;
      const updated = await goalApi.runNow(goal.id);
      replaceGoal(updated);
      if (historyGoalIdRef.current === goal.id) {
        void loadRunsForGoal(goal.id, false);
      }
      if (isDeliveredStatus(updated.lastDeliveryStatus)) {
        showToast(
          zh
            ? `「${updated.title}」执行完成并已推送到 IM。`
            : `"${updated.title}" finished and delivered to IM.`,
        );
      } else if (updated.lastDeliveryStatus === "skipped") {
        showToast(
          zh
            ? `「${updated.title}」巡检完成，暂无新变化（已静默跳过推送）。`
            : `"${updated.title}" checked with no new updates (quietly skipped).`,
        );
      } else if (updated.lastDeliveryStatus === "failed") {
        showToast(
          zh
            ? `「${updated.title}」内容已生成，但 IM 推送失败，可点击「重新推送」。`
            : `"${updated.title}" generated output, but IM delivery failed.`,
        );
      } else {
        showToast(
          zh
            ? `「${updated.title}」已执行完成。`
            : `"${updated.title}" run completed.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setGoalBusy(goal.id, false);
      setLiveRuns((prev) => {
        if (!(goal.id in prev)) return prev;
        const next = { ...prev };
        delete next[goal.id];
        return next;
      });
    }
  };

  const handleInterrupt = async (goal: Goal) => {
    try {
      const goalApi = await commands;
      await goalApi.interruptSession(goal.sessionId);
      showToast(
        zh
          ? `已发送停止指令给「${goal.title}」。`
          : `Stop signal sent to "${goal.title}".`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleResolveApproval = async (
    goal: Goal,
    decision: "allow_once" | "allow_session" | "deny",
  ) => {
    const approval = goal.pendingApproval;
    if (!approval || resolvingApprovalId === approval.requestId) return;
    setResolvingApprovalId(approval.requestId);
    setError(null);
    try {
      const goalApi = await commands;
      await goalApi.respondApproval(
        goal.sessionId,
        approval.requestId,
        decision,
        decision === "allow_session" ? approval.suggestedScope : null,
      );
      showToast(
        decision === "deny"
          ? zh
            ? `已拒绝「${goal.title}」的敏感操作请求。`
            : `Denied approval request for "${goal.title}".`
          : zh
            ? `已批准「${goal.title}」继续执行，后台任务将自动恢复。`
            : `Approved "${goal.title}" — background execution resuming.`,
      );
      void loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setResolvingApprovalId(null);
    }
  };

  const handleRedeliver = async (goal: Goal, runId?: string) => {
    const key = runId ?? goal.id;
    setRedeliveringRunId(key);
    setError(null);
    try {
      const goalApi = await commands;
      const { goal: updated } = await goalApi.redeliver(goal.id, runId);
      replaceGoal(updated);
      if (historyGoalIdRef.current === goal.id) {
        void loadRunsForGoal(goal.id, true);
      }
      showToast(
        zh
          ? "已重新推送到目标 IM 聊天。"
          : "Redelivered to the configured IM chat.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      if (historyGoalIdRef.current === goal.id) {
        void loadRunsForGoal(goal.id, true);
      }
    } finally {
      setRedeliveringRunId(null);
    }
  };

  const handleDelete = async (goal: Goal) => {
    if (pendingDeleteId !== goal.id) {
      setPendingDeleteId(goal.id);
      return;
    }
    setPendingDeleteId(null);
    setGoalBusy(goal.id, true);
    setError(null);
    try {
      const goalApi = await commands;
      await goalApi.remove(goal.id);
      setGoals((prev) => prev.filter((g) => g.id !== goal.id));
      if (historyGoalId === goal.id) setHistoryGoalId(null);
      showToast(zh ? `已删除「${goal.title}」。` : `Deleted "${goal.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setGoalBusy(goal.id, false);
    }
  };

  // Drawer open / close helpers
  const openCreateDrawer = (initialDraft?: EditorDraft) => {
    const next = initialDraft ?? defaultEditorDraft(channels, browserTz);
    setEditingGoal(null);
    setDraft(next);
    setInitialDraftSig(draftSignature(next));
    setEditorMode("create");
    setEditorError(null);
    setConfirmDiscard(false);
    setAdvancedOpen(false);
    setNlInput("");
    setNlMatchedNotes([]);
    setNlUndoDraft(null);
    setTestPushStatus(null);
    setHistoryGoalId(null);
  };

  const openEditDrawer = (goal: Goal) => {
    const next = draftFromGoal(goal, browserTz);
    setEditingGoal(goal);
    setDraft(next);
    setInitialDraftSig(draftSignature(next));
    setEditorMode("edit");
    setEditorError(null);
    setConfirmDiscard(false);
    setAdvancedOpen(false);
    setNlInput("");
    setNlMatchedNotes([]);
    setNlUndoDraft(null);
    setTestPushStatus(null);
    setHistoryGoalId(null);
  };

  const isEditorDirty =
    editorMode !== "closed" && draftSignature(draft) !== initialDraftSig;

  const requestCloseEditor = useCallback(() => {
    if (editorSaving) return;
    if (isEditorDirty) {
      setConfirmDiscard(true);
      return;
    }
    setEditorMode("closed");
    setConfirmDiscard(false);
  }, [editorSaving, isEditorDirty]);

  const forceCloseEditor = useCallback(() => {
    setEditorMode("closed");
    setConfirmDiscard(false);
  }, []);

  // Global Escape for drawers
  useEffect(() => {
    if (editorMode === "closed" && !historyGoalId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (editorMode !== "closed") requestCloseEditor();
        else if (historyGoalId) setHistoryGoalId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editorMode, historyGoalId, requestCloseEditor]);

  // Focus first field when opening drawer
  useEffect(() => {
    if (editorMode !== "closed") {
      requestAnimationFrame(() => {
        editorDrawerRef.current
          ?.querySelector<HTMLElement>("input, textarea, button")
          ?.focus();
      });
    }
  }, [editorMode]);

  useEffect(() => {
    if (historyGoalId) {
      requestAnimationFrame(() => {
        historyDrawerRef.current?.querySelector<HTMLElement>("button")?.focus();
      });
    }
  }, [historyGoalId]);

  const computedCronExpr = useMemo(() => {
    if (draft.taskKind !== "recurring" || draft.frequency === "interval") {
      return null;
    }
    return buildCronFromForm(
      draft.frequency,
      draft.time,
      draft.weekdays,
      draft.customCron,
    );
  }, [
    draft.customCron,
    draft.frequency,
    draft.taskKind,
    draft.time,
    draft.weekdays,
  ]);

  const cronValidationError = useMemo(() => {
    if (!computedCronExpr) return null;
    return validateFiveFieldCron(computedCronExpr);
  }, [computedCronExpr]);

  const upcomingPreviewRuns = useMemo(() => {
    if (draft.taskKind !== "recurring") return [];
    if (draft.frequency === "interval") {
      const secs =
        Math.max(1, draft.intervalValue) *
        (draft.intervalUnit === "hours" ? 3600 : 60);
      const base = Date.now();
      return [1, 2, 3].map((idx) => new Date(base + idx * secs * 1000));
    }
    if (!computedCronExpr || cronValidationError) return [];
    return computeNextCronRuns(computedCronExpr, draft.timezone, 3);
  }, [
    computedCronExpr,
    cronValidationError,
    draft.frequency,
    draft.intervalUnit,
    draft.intervalValue,
    draft.taskKind,
    draft.timezone,
  ]);

  const selectedEditorChannel = useMemo(
    () => channels.find((c) => c.id === draft.deliveryChannelId) ?? null,
    [channels, draft.deliveryChannelId],
  );

  const handleApplyNaturalInput = () => {
    if (!nlInput.trim()) return;
    const parsed = parseNaturalSchedule(nlInput, channels, browserTz, zh);
    setNlUndoDraft(draft);
    setDraft((prev) => ({
      ...prev,
      title: parsed.title ?? prev.title,
      prompt: parsed.prompt ?? prev.prompt,
      taskKind: parsed.taskKind ?? prev.taskKind,
      frequency: parsed.frequency ?? prev.frequency,
      time: parsed.time ?? prev.time,
      weekdays: parsed.weekdays ?? prev.weekdays,
      intervalValue: parsed.intervalValue ?? prev.intervalValue,
      intervalUnit: parsed.intervalUnit ?? prev.intervalUnit,
      timezone: parsed.timezone ?? prev.timezone,
      deliverToIm: parsed.deliveryChannelId ? true : prev.deliverToIm,
      deliveryChannelId: parsed.deliveryChannelId ?? prev.deliveryChannelId,
      deliveryChatId:
        parsed.deliveryChatId !== undefined
          ? parsed.deliveryChatId
          : prev.deliveryChatId,
    }));
    setNlMatchedNotes(parsed.matchedNotes);
  };

  const handleTestImPush = async () => {
    if (!imCommands || !draft.deliveryChannelId) return;
    setTestPushBusy(true);
    setTestPushStatus(null);
    try {
      const chatId = draft.deliveryChatId.trim() || undefined;
      const imApi = await imCommands;
      const result = await imApi.sendDirect(draft.deliveryChannelId, {
        message: zh
          ? `✅ OctoSpace 定时任务推送通道测试成功（任务：${draft.title.trim() || "未命名任务"}）。`
          : `✅ OctoSpace automation test push succeeded (${draft.title.trim() || "Untitled"}).`,
        ...(chatId ? { chat_id: chatId } : {}),
      });
      if (result.chat_id && !draft.deliveryChatId.trim()) {
        setDraft((prev) => ({ ...prev, deliveryChatId: result.chat_id }));
      }
      setTestPushStatus({
        kind: "ok",
        text: zh
          ? `测试消息已发送（目标 ${result.chat_id}）`
          : `Test message sent (${result.chat_id})`,
      });
    } catch (err) {
      setTestPushStatus({
        kind: "err",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTestPushBusy(false);
    }
  };

  const handleSubmitEditor = async (event?: FormEvent) => {
    event?.preventDefault();
    const title = draft.title.trim();
    const prompt = draft.prompt.trim();
    if (!title || !prompt) {
      setEditorError(
        zh
          ? "请填写任务名称和任务指令。"
          : "Please enter both a title and prompt.",
      );
      return;
    }
    if (draft.taskKind === "recurring" && draft.frequency !== "interval") {
      if (!computedCronExpr || cronValidationError) {
        setEditorError(
          cronValidationError ??
            (zh ? "Cron 表达式无效。" : "Invalid cron expression."),
        );
        return;
      }
    }
    if (draft.deliverToIm && !draft.deliveryChannelId) {
      setEditorError(
        zh
          ? "请选择一个 IM 推送通道，或关闭 IM 推送开关。"
          : "Select an IM channel or turn off IM delivery.",
      );
      return;
    }

    const intervalSecs =
      draft.taskKind === "recurring" && draft.frequency === "interval"
        ? Math.max(
            60,
            Math.round(
              draft.intervalValue *
                (draft.intervalUnit === "hours" ? 3600 : 60),
            ),
          )
        : draft.taskKind === "trigger" &&
            (draft.triggerKind === "mcp_poll" ||
              draft.triggerKind === "calendar_upcoming")
          ? Math.max(60, Math.round((draft.triggerPollMins || 5) * 60))
          : null;
    const cronExpr =
      draft.taskKind === "recurring" && draft.frequency !== "interval"
        ? computedCronExpr
        : null;
    const timezone = cronExpr ? draft.timezone || browserTz : null;

    let trigger: GoalTrigger | null = null;
    if (draft.taskKind === "trigger") {
      if (draft.triggerKind === "calendar_upcoming") {
        const connectorId = draft.triggerConnectorId.trim();
        if (!connectorId) {
          setEditorError(
            zh
              ? "请选择或填写日历 MCP 连接器 ID（例如 google-calendar-mcp）。"
              : "Enter or select a Calendar MCP connector ID.",
          );
          return;
        }
        trigger = {
          kind: "calendar_upcoming",
          connector_id: connectorId,
          lead_mins: Math.max(1, Math.min(180, draft.triggerLeadMins || 15)),
        };
      } else if (draft.triggerKind === "mcp_poll") {
        const connectorId = draft.triggerConnectorId.trim();
        const toolName = draft.triggerToolName.trim();
        if (!connectorId || !toolName) {
          setEditorError(
            zh
              ? "请填写 MCP 连接器 ID 与轮询工具名称。"
              : "Enter both MCP connector ID and tool name.",
          );
          return;
        }
        let parsedArgs: Record<string, unknown> = {};
        if (draft.triggerArgsJson.trim()) {
          try {
            const raw = JSON.parse(draft.triggerArgsJson) as unknown;
            if (!isRecord(raw)) {
              throw new Error(
                zh ? "工具参数必须是 JSON 对象。" : "Arguments must be a JSON object.",
              );
            }
            parsedArgs = raw;
          } catch (err) {
            setEditorError(
              err instanceof Error
                ? err.message
                : zh
                  ? "工具参数 JSON 格式无效。"
                  : "Invalid JSON arguments.",
            );
            return;
          }
        }
        trigger = {
          kind: "mcp_poll",
          connector_id: connectorId,
          tool_name: toolName,
          arguments: parsedArgs,
          ...(draft.triggerMatchContains.trim()
            ? { match_contains: draft.triggerMatchContains.trim() }
            : {}),
        };
      } else if (draft.triggerKind === "im_event") {
        const channelId = draft.triggerImChannelId.trim();
        if (!channelId) {
          setEditorError(
            zh
              ? "请选择要监听的 IM 通道。"
              : "Select an IM channel to watch.",
          );
          return;
        }
        const keywords = draft.triggerImKeywords
          .split(/[,，\n]/)
          .map((s) => s.trim())
          .filter(Boolean);
        trigger = {
          kind: "im_event",
          channel_id: channelId,
          on_mention: draft.triggerImOnMention,
          keywords,
        };
      } else if (draft.triggerKind === "webhook") {
        const events = draft.triggerWebhookEvents
          .split(/[,，\n]/)
          .map((s) => s.trim())
          .filter(Boolean);
        trigger = {
          kind: "webhook",
          ...(draft.triggerWebhookProvider.trim() &&
          draft.triggerWebhookProvider !== "generic"
            ? { provider: draft.triggerWebhookProvider.trim() }
            : {}),
          event_filter: events,
        };
      } else if (draft.triggerKind === "run_at") {
        const atMs = Date.parse(draft.triggerRunAtLocal);
        if (!Number.isFinite(atMs)) {
          setEditorError(
            zh ? "请选择有效的触发时间。" : "Pick a valid trigger date/time.",
          );
          return;
        }
        trigger = { kind: "run_at", at_ms: atMs };
      }
    }

    const deliveryChannelId = draft.deliverToIm
      ? draft.deliveryChannelId
      : null;
    const deliveryChatId =
      draft.deliverToIm && draft.deliveryChatId.trim()
        ? draft.deliveryChatId.trim()
        : null;
    const maxTurns = Math.max(
      1,
      Math.min(
        10000,
        Math.round(
          draft.maxTurns || (draft.taskKind === "until-done" ? 6 : 365),
        ),
      ),
    );

    setEditorSaving(true);
    setEditorError(null);
    try {
      const goalApi = await commands;
      if (editorMode === "edit" && editingGoal) {
        const updated = await goalApi.update(editingGoal.id, {
          title,
          prompt,
          maxTurns,
          intervalSecs,
          cronExpr,
          timezone,
          trigger,
          deliveryChannelId,
          deliveryChatId,
        });
        replaceGoal(updated);
        if (updated.webhookPath) {
          setCreatedWebhook({
            title: updated.title,
            url: `${window.location.origin}${updated.webhookPath}`,
          });
        }
        showToast(
          zh ? `已保存「${updated.title}」。` : `Saved "${updated.title}".`,
        );
      } else {
        const created = await goalApi.create({
          title,
          prompt,
          ...(workspaceRoot ? { workspaceRoot } : {}),
          maxTurns,
          ...(intervalSecs ? { intervalSecs } : {}),
          ...(cronExpr ? { cronExpr } : {}),
          ...(timezone ? { timezone } : {}),
          ...(trigger ? { trigger } : {}),
          ...(deliveryChannelId ? { deliveryChannelId } : {}),
          ...(deliveryChatId ? { deliveryChatId } : {}),
        });
        replaceGoal(created);
        if (created.webhookPath) {
          setCreatedWebhook({
            title: created.title,
            url: `${window.location.origin}${created.webhookPath}`,
          });
        }
        onCreated?.();
        showToast(
          zh
            ? `已创建并启用「${created.title}」。`
            : `Created "${created.title}".`,
        );
      }
      setEditorMode("closed");
      setConfirmDiscard(false);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    } finally {
      setEditorSaving(false);
    }
  };

  const historyGoal = useMemo(
    () =>
      historyGoalId
        ? (goals.find((g) => g.id === historyGoalId) ?? null)
        : null,
    [goals, historyGoalId],
  );

  const tzOptions = useMemo(
    () => timezoneOptionsFor(draft.timezone),
    [draft.timezone],
  );

  const workspaceDisplay = cleanWorkspaceLabel(
    workspaceName,
    workspaceRoot,
    zh,
  );

  return (
    <div className={styles.root}>
      <div className={styles.scroll}>
        <div className={styles.page}>
          {/* Integrated Deduplicated Header */}
          <header className={styles.pageHeader}>
            <div className={styles.titleBlock}>
              <div className={styles.titleRow}>
                {onBack ? (
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSm} ${styles.mobileBackBtn}`}
                    onClick={onBack}
                  >
                    ← {zh ? "返回" : "Back"}
                  </button>
                ) : null}
                <h1>{zh ? "应用与自动化" : "Apps & Automations"}</h1>
                {channels.length > 0 ? (
                  channels.slice(0, 3).map((ch) => {
                    const online = isChannelOnline(ch);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        className={styles.imChip}
                        onClick={onOpenImSettings}
                        title={
                          zh
                            ? `查看 ${ch.name} 通道配置`
                            : `Configure ${ch.name}`
                        }
                      >
                        <span
                          className={`${styles.dot} ${
                            online
                              ? styles.dotGreen
                              : ch.enabled
                                ? styles.dotAmber
                                : styles.dotMuted
                          }`}
                        />
                        <span>
                          {providerShortName(ch.provider, zh)}{" "}
                          {online
                            ? zh
                              ? "已连接"
                              : "Connected"
                            : ch.enabled
                              ? zh
                                ? "连接中"
                                : "Connecting"
                              : zh
                                ? "已关闭"
                                : "Disabled"}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <button
                    type="button"
                    className={`${styles.imChip} ${styles.imChipWarn}`}
                    onClick={onOpenImSettings}
                  >
                    <span className={`${styles.dot} ${styles.dotAmber}`} />
                    <span>
                      {zh
                        ? "未连接 IM · 去配置 →"
                        : "No IM connected · Setup →"}
                    </span>
                  </button>
                )}
              </div>
              <p className={styles.subtitle}>
                {zh
                  ? "一键开启 GitHub PR 哨兵、会前简报与重要邮件雷达，或按本地时间/事件自动调度并直推 IM。"
                  : "Enable ready-to-use GitHub, Calendar, and Email apps in one click, or build custom schedules & event triggers."}
              </p>
            </div>

            <div className={styles.headerActions}>
              <button
                type="button"
                className={styles.btn}
                onClick={() => void loadAll(false)}
                disabled={loading}
              >
                {zh ? "刷新" : "Refresh"}
              </button>
              <button
                type="button"
                data-open-apps-library
                className={`${styles.btn} ${
                  pageView === "apps" ? styles.btnTinted : ""
                }`}
                onClick={() =>
                  setPageView((v) => (v === "apps" ? "tasks" : "apps"))
                }
              >
                {pageView === "apps"
                  ? zh
                    ? `← 返回任务 (${goals.length})`
                    : `← Back to tasks (${goals.length})`
                  : zh
                    ? `应用库 (${OCTO_APPS.length})`
                    : `App Library (${OCTO_APPS.length})`}
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={() => openCreateDrawer()}
              >
                + {zh ? "新建任务" : "New Automation"}
              </button>
            </div>
          </header>

          {/* Inline Toast / Error */}
          {toast ? (
            <div className={styles.toastBar} role="status">
              <span>{toast}</span>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                onClick={() => setToast(null)}
              >
                {zh ? "知道了" : "Dismiss"}
              </button>
            </div>
          ) : null}

          {createdWebhook ? (
            <div className={styles.webhookBanner} role="status" data-webhook-banner>
              <div className={styles.approvalHead}>
                <strong>
                  {zh
                    ? `Webhook 地址已生成（${createdWebhook.title}）— 仅显示这一次，请及时复制保存`
                    : `Webhook URL generated (${createdWebhook.title}) — shown once, copy now`}
                </strong>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                  onClick={() => setCreatedWebhook(null)}
                >
                  {zh ? "关闭" : "Dismiss"}
                </button>
              </div>
              <div className={styles.webhookRow}>
                <code className={styles.webhookCode}>{createdWebhook.url}</code>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSm} ${styles.btnTinted}`}
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(createdWebhook.url)
                      .then(() => {
                        setCopiedWebhook(true);
                        setTimeout(() => setCopiedWebhook(false), 1800);
                      });
                  }}
                >
                  {copiedWebhook
                    ? zh
                      ? "已复制"
                      : "Copied"
                    : zh
                      ? "复制地址"
                      : "Copy URL"}
                </button>
              </div>
            </div>
          ) : null}

          {error ? (
            <div className={styles.errorBanner} role="alert">
              {error}
            </div>
          ) : null}

          {/* 3-Tile KPI Summary Strip */}
          {!loading && goals.length > 0 ? (
            <section
              className={styles.kpiStrip}
              aria-label={zh ? "运行概览" : "Automation overview"}
            >
              <div className={styles.kpiTile}>
                <span className={styles.kpiLabel}>
                  <span
                    className={`${styles.dot} ${
                      kpiStats.runningCount > 0
                        ? `${styles.dotBlue} ${styles.dotPulse}`
                        : styles.dotGreen
                    }`}
                  />
                  {zh ? "已启用任务" : "Active tasks"}
                </span>
                <div className={styles.kpiValueRow}>
                  <span className={`${styles.kpiValue} ${styles.mono}`}>
                    {kpiStats.activeCount} / {goals.length}
                  </span>
                  <span className={styles.kpiSub}>
                    {kpiStats.runningCount > 0
                      ? zh
                        ? `${kpiStats.runningCount} 个执行中`
                        : `${kpiStats.runningCount} running`
                      : zh
                        ? `${kpiStats.pausedCount} 个已暂停`
                        : `${kpiStats.pausedCount} paused`}
                  </span>
                </div>
              </div>

              <div className={styles.kpiTile}>
                <span className={styles.kpiLabel}>
                  {zh ? "下次触发" : "Next trigger"}
                </span>
                <div className={styles.kpiValueRow}>
                  {kpiStats.earliest ? (
                    <>
                      <span className={`${styles.kpiValue} ${styles.mono}`}>
                        {formatRelativeCountdown(
                          kpiStats.earliest.at,
                          zh,
                          nowDate,
                        )}
                      </span>
                      <span
                        className={styles.kpiSub}
                        title={kpiStats.earliest.goal.title}
                      >
                        {kpiStats.earliest.goal.title} ·{" "}
                        {formatLocalDateTime(
                          kpiStats.earliest.at,
                          kpiStats.earliest.goal.timezone,
                          zh,
                          nowDate,
                        )}
                      </span>
                    </>
                  ) : (
                    <span className={styles.kpiSub}>
                      {zh ? "暂无启用中的定时计划" : "No upcoming schedule"}
                    </span>
                  )}
                </div>
              </div>

              <div className={styles.kpiTile}>
                <span className={styles.kpiLabel}>
                  {zh ? "近 24 小时执行" : "Last 24h runs"}
                </span>
                <div className={styles.kpiValueRow}>
                  <span className={`${styles.kpiValue} ${styles.mono}`}>
                    {kpiStats.recentCount} {zh ? "次" : "runs"}
                  </span>
                  <span className={styles.kpiSub}>
                    {kpiStats.attentionTotal > 0
                      ? zh
                        ? `${kpiStats.attentionTotal} 项需要处理`
                        : `${kpiStats.attentionTotal} need attention`
                      : zh
                        ? "全部推送正常"
                        : "All healthy"}
                  </span>
                </div>
              </div>
            </section>
          ) : null}

          {/* Top-level Octo App Library View */}
          {!loading && pageView === "apps" ? (
            <section className={styles.templateSection}>
              <div className={styles.sectionHead}>
                <span className={styles.sectionTitle}>
                  {zh
                    ? "Octo 应用库 — 无需手写 JSON，填 1 个参数即可一键开启"
                    : "Octo App Library — enable proactive assistants in one step"}
                </span>
              </div>
              <OctoAppsGallery
                goalCommands={commands}
                goals={goals}
                connectors={mcpConnectors}
                channels={channels}
                workspaceRoot={workspaceRoot}
                zh={zh}
                onEnabled={(created) => {
                  replaceGoal(created);
                  onCreated?.();
                  if (created.webhookPath) {
                    setCreatedWebhook({
                      title: created.title,
                      url: `${window.location.origin}${created.webhookPath}`,
                    });
                  }
                  showToast(
                    zh
                      ? `已开启「${created.title}」。`
                      : `Enabled "${created.title}".`,
                  );
                }}
                {...(onOpenConnectors ? { onOpenConnectors } : {})}
                {...(onOpenImSettings ? { onOpenImSettings } : {})}
                onOpenGoals={() => setPageView("tasks")}
              />
            </section>
          ) : null}

          {/* Auto-Collapsed Quick Templates Strip when goals >= 1 */}
          {!loading && pageView === "tasks" && goals.length > 0 ? (
            templatesExpanded ? (
              <section className={styles.templateSection}>
                <div className={styles.sectionHead}>
                  <span className={styles.sectionTitle}>
                    {zh ? "快速模板（一键带入并调整）" : "Quick templates"}
                  </span>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                    onClick={() => setTemplatesExpanded(false)}
                  >
                    {zh ? "收起 ⌃" : "Collapse ⌃"}
                  </button>
                </div>
                <div className={styles.templateGrid}>
                  {GOAL_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className={styles.templateCard}
                      onClick={() =>
                        openCreateDrawer(
                          draftFromTemplate(tpl, channels, browserTz, zh),
                        )
                      }
                    >
                      <div className={styles.templateTop}>
                        <span className={styles.templateIcon}>
                          <TemplateIcon kind={tpl.icon} />
                        </span>
                        <span className={styles.templateTag}>
                          {zh ? tpl.tagZh : tpl.tagEn}
                        </span>
                      </div>
                      <span className={styles.templateName}>
                        {zh ? tpl.nameZh : tpl.nameEn}
                      </span>
                      <span className={styles.templateDesc}>
                        {zh ? tpl.descZh : tpl.descEn}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              <div className={styles.templateBarCollapsed}>
                <div className={styles.templateBarLeft}>
                  <span className={styles.templateBarLabel}>
                    {zh ? "快速模板" : "Templates"}
                  </span>
                  {GOAL_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className={styles.quickTplChip}
                      onClick={() =>
                        openCreateDrawer(
                          draftFromTemplate(tpl, channels, browserTz, zh),
                        )
                      }
                    >
                      <TemplateIcon kind={tpl.icon} size={13} />
                      <span>{zh ? tpl.nameZh : tpl.nameEn}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                  onClick={() => setTemplatesExpanded(true)}
                >
                  {zh ? "展开说明 ⌄" : "Details ⌄"}
                </button>
              </div>
            )
          ) : null}

          {/* Filter Tabs & Search Toolbar */}
          {!loading && pageView === "tasks" && goals.length > 0 ? (
            <div className={styles.toolbar}>
              <div
                className={styles.tabs}
                role="tablist"
                aria-label={zh ? "按状态筛选任务" : "Filter automations"}
              >
                {(
                  [
                    ["all", zh ? "全部" : "All"],
                    ["active", zh ? "已启用" : "Active"],
                    ["paused", zh ? "已暂停" : "Paused"],
                    ["completed", zh ? "已完成" : "Completed"],
                    ["failed", zh ? "异常" : "Attention"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={filterTab === key}
                    className={`${styles.tab} ${
                      filterTab === key ? styles.tabActive : ""
                    }`}
                    onClick={() => setFilterTab(key)}
                  >
                    <span>{label}</span>
                    <span className={styles.tabCount}>{tabCounts[key]}</span>
                  </button>
                ))}
              </div>

              <div className={styles.searchWrap}>
                <span className={styles.searchIcon} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                    <circle
                      cx="7.2"
                      cy="7.2"
                      r="4.7"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                    <path
                      d="m10.8 10.8 3 3"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <input
                  type="search"
                  className={styles.searchInput}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    zh
                      ? "搜索任务、指令或推送通道…"
                      : "Search tasks, prompts, channels…"
                  }
                  aria-label={zh ? "搜索定时任务" : "Search automations"}
                />
              </div>
            </div>
          ) : null}

          {/* Main List / Loading / Empty State */}
          {loading ? (
            <div className={styles.filterEmpty}>
              <span>{zh ? "正在加载定时任务…" : "Loading automations…"}</span>
            </div>
          ) : pageView === "apps" ? null : goals.length === 0 ? (
            <>
              {onlineChannels.length === 0 ? (
                <div className={styles.warnBanner}>
                  <span>
                    {zh
                      ? "尚未连接 IM 通道 — 定时任务仍可在工作区内执行，配置 Telegram 或飞书后即可自动推送到手机。"
                      : "No IM channel connected yet — tasks still run locally; connect Telegram or Feishu for mobile delivery."}
                  </span>
                  {onOpenImSettings ? (
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSm}`}
                      onClick={onOpenImSettings}
                    >
                      {zh ? "前往 IM 配置 →" : "Configure IM →"}
                    </button>
                  ) : null}
                </div>
              ) : null}

              <section className={styles.emptyHero}>
                <div className={styles.emptyHeroTop}>
                  <span className={styles.emptyHeroIcon} aria-hidden="true">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                      <circle
                        cx="12"
                        cy="12"
                        r="8.5"
                        stroke="currentColor"
                        strokeWidth="1.7"
                      />
                      <path
                        d="M12 7.5V12l3.2 2"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <h2>
                    {zh
                      ? "让 Agent 按你的作息自动工作"
                      : "Put your agent on autopilot"}
                  </h2>
                  <p>
                    {zh
                      ? "创建定时新闻简报、美股收盘复盘、每周 PDF 研究报告或网页变更巡检，执行完自动推送到你的 Telegram / 飞书。"
                      : "Schedule daily briefings, market recaps, weekly PDF reports, or webpage monitors delivered straight to Telegram or Feishu."}
                  </p>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    onClick={() => openCreateDrawer()}
                  >
                    +{" "}
                    {zh ? "创建第一个定时任务" : "Create your first automation"}
                  </button>
                </div>

                <div className={styles.templateGrid}>
                  {GOAL_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className={styles.templateCard}
                      onClick={() =>
                        openCreateDrawer(
                          draftFromTemplate(tpl, channels, browserTz, zh),
                        )
                      }
                    >
                      <div className={styles.templateTop}>
                        <span className={styles.templateIcon}>
                          <TemplateIcon kind={tpl.icon} />
                        </span>
                        <span className={styles.templateTag}>
                          {zh ? tpl.tagZh : tpl.tagEn}
                        </span>
                      </div>
                      <span className={styles.templateName}>
                        {zh ? tpl.nameZh : tpl.nameEn}
                      </span>
                      <span className={styles.templateDesc}>
                        {zh ? tpl.descZh : tpl.descEn}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          ) : visibleGoals.length === 0 ? (
            <div className={styles.filterEmpty}>
              <span>
                {zh
                  ? "没有符合当前筛选条件的定时任务。"
                  : "No automations match the current filter."}
              </span>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSm}`}
                onClick={() => {
                  setFilterTab("all");
                  setSearchQuery("");
                }}
              >
                {zh ? "清空筛选" : "Clear filters"}
              </button>
            </div>
          ) : (
            <ul className={styles.cardList}>
              {visibleGoals.map((goal) => {
                const live = liveRuns[goal.id];
                const isRunning = Boolean(live);
                const isBusy = busyGoalIds.has(goal.id);
                const deliveryFailed = goal.lastDeliveryStatus === "failed";
                const deliveryOk = isDeliveredStatus(goal.lastDeliveryStatus);
                const isWaitingApproval =
                  goal.status === "waiting_approval" ||
                  goal.pendingApproval !== null;
                const channel = goal.deliveryChannelId
                  ? (channelById.get(goal.deliveryChannelId) ?? null)
                  : null;
                const nextRun = computeGoalNextRun(goal, nowDate);
                const elapsedSec = live
                  ? Math.max(1, Math.round((nowMs - live.startedAt) / 1000))
                  : 0;
                const latestStep = live?.steps[live.steps.length - 1] ?? null;
                const canToggleSwitch =
                  goal.status === "active" || goal.status === "paused";

                let pillClass = styles.pillPaused;
                let pillDot = styles.dotMuted;
                let pillText = zh ? "已暂停" : "Paused";
                if (isWaitingApproval) {
                  pillClass = styles.pillWarn;
                  pillDot = `${styles.dotAmber} ${styles.dotPulse}`;
                  pillText = zh ? "待审批" : "Awaiting approval";
                } else if (isRunning) {
                  pillClass = styles.pillRunning;
                  pillDot = `${styles.dotBlue} ${styles.dotPulse}`;
                  pillText = zh
                    ? `执行中 · ${elapsedSec}s`
                    : `Running · ${elapsedSec}s`;
                } else if (goal.status === "failed") {
                  pillClass = styles.pillFailed;
                  pillDot = styles.dotRed;
                  pillText = zh ? "执行异常" : "Failed";
                } else if (deliveryFailed) {
                  pillClass = styles.pillWarn;
                  pillDot = styles.dotAmber;
                  pillText = zh ? "推送失败" : "Delivery failed";
                } else if (goal.status === "active") {
                  pillClass = styles.pillScheduled;
                  pillDot = styles.dotGreen;
                  pillText = zh ? "已启用" : "Active";
                } else if (goal.status === "completed") {
                  pillText = zh ? "已完成" : "Completed";
                } else if (goal.status === "cancelled") {
                  pillText = zh ? "已取消" : "Cancelled";
                }

                const cardClass = [
                  styles.card,
                  isWaitingApproval || deliveryFailed
                    ? styles.cardWarn
                    : isRunning
                      ? styles.cardRunning
                      : goal.status === "paused"
                        ? styles.cardPaused
                        : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                const recipientLabel = resolveRecipientLabel(
                  goal.deliveryChannelId,
                  goal.deliveryChatId,
                );

                return (
                  <li key={goal.id} className={cardClass}>
                    <div className={styles.cardHead}>
                      <div className={styles.cardTitleGroup}>
                        <div className={styles.cardTitleLine}>
                          <span className={styles.cardTitle}>{goal.title}</span>
                          <span className={`${styles.statusPill} ${pillClass}`}>
                            <span className={`${styles.dot} ${pillDot}`} />
                            <span>{pillText}</span>
                          </span>
                          {goal.trigger ? (
                            <span className={styles.triggerPill}>
                              {zh ? "事件驱动" : "Event"}
                            </span>
                          ) : null}
                          {goal.cronExpr && !goal.timezone ? (
                            <span
                              className={`${styles.statusPill} ${styles.pillWarn}`}
                              title={
                                zh
                                  ? "当前按 UTC 调度，点「编辑」可一键迁移至本地时区"
                                  : "Legacy UTC schedule — edit to migrate to local timezone"
                              }
                            >
                              UTC
                            </span>
                          ) : null}
                        </div>

                        <div className={styles.metaRow}>
                          <span
                            className={`${styles.metaItem} ${styles.metaStrong}`}
                          >
                            <svg
                              width="13"
                              height="13"
                              viewBox="0 0 16 16"
                              fill="none"
                              aria-hidden="true"
                            >
                              <circle
                                cx="8"
                                cy="8"
                                r="6"
                                stroke="currentColor"
                                strokeWidth="1.4"
                              />
                              <path
                                d="M8 4.8V8l2.2 1.4"
                                stroke="currentColor"
                                strokeWidth="1.4"
                                strokeLinecap="round"
                              />
                            </svg>
                            <span>
                              {formatScheduleHuman(
                                goal.cronExpr,
                                goal.intervalSecs,
                                goal.timezone,
                                zh,
                                goal.trigger,
                              )}
                            </span>
                          </span>

                          {goal.lastCheckedAt && goal.trigger ? (
                            <span className={styles.metaItem}>
                              {zh ? "上次检查：" : "Checked: "}
                              <span className={styles.mono}>
                                {formatLocalDateTime(
                                  new Date(goal.lastCheckedAt),
                                  goal.timezone,
                                  zh,
                                  nowDate,
                                )}
                              </span>
                            </span>
                          ) : null}

                          {nextRun ? (
                            <span className={styles.metaItem}>
                              {zh ? "下次：" : "Next: "}
                              <span className={styles.mono}>
                                {formatLocalDateTime(
                                  nextRun,
                                  goal.timezone,
                                  zh,
                                  nowDate,
                                )}
                              </span>
                              <span>
                                （
                                {formatRelativeCountdown(nextRun, zh, nowDate)}
                                ）
                              </span>
                            </span>
                          ) : goal.status === "paused" ? (
                            <span className={styles.metaItem}>
                              {zh ? "定时触发已暂停" : "Schedule paused"}
                            </span>
                          ) : null}

                          {goal.deliveryChannelId ? (
                            <span className={styles.imBadge}>
                              <ImProviderBadgeIcon
                                provider={channel?.provider ?? "telegram"}
                              />
                              <span>{recipientLabel}</span>
                              {deliveryOk ? (
                                <span
                                  className={styles.deliveryOk}
                                  title={
                                    zh
                                      ? "最近一次已送达"
                                      : "Last push delivered"
                                  }
                                >
                                  ✓
                                </span>
                              ) : deliveryFailed ? (
                                <span
                                  className={styles.deliveryWarn}
                                  title={
                                    goal.lastDeliveryError ??
                                    (zh ? "推送失败" : "Delivery failed")
                                  }
                                >
                                  !
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            <span className={styles.metaItem}>
                              {zh ? "仅保存在工作区" : "Workspace only"}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={goal.status === "active"}
                        aria-label={
                          goal.status === "active"
                            ? zh
                              ? `暂停「${goal.title}」`
                              : `Pause ${goal.title}`
                            : zh
                              ? `启用「${goal.title}」`
                              : `Enable ${goal.title}`
                        }
                        className={`${styles.switch} ${
                          goal.status === "active" ? styles.switchOn : ""
                        }`}
                        disabled={!canToggleSwitch || isBusy}
                        onClick={() => void handleToggleSwitch(goal)}
                      >
                        <span className={styles.switchThumb} />
                      </button>
                    </div>

                    {/* Inline Approval Strip when waiting for user confirmation */}
                    {goal.pendingApproval ? (
                      <div
                        className={styles.approvalStrip}
                        data-goal-approval={goal.pendingApproval.requestId}
                      >
                        <div className={styles.approvalHead}>
                          <span className={styles.approvalTitle}>
                            <span>
                              {zh
                                ? "需要审批后继续执行"
                                : "Approval required to continue"}
                            </span>
                            <span className={styles.approvalToolBadge}>
                              {goal.pendingApproval.toolName}
                            </span>
                          </span>
                        </div>
                        <p className={styles.approvalSummary}>
                          {goal.pendingApproval.summary}
                        </p>
                        <div className={styles.approvalFooter}>
                          <span className={styles.approvalHint}>
                            {goal.deliveryChannelId
                              ? zh
                                ? "已同步推送审批卡片到 IM，在此或手机端审批均可生效"
                                : "Synced with IM approval card — respond here or in IM"
                              : zh
                                ? "批准后后台任务将自动继续"
                                : "Background execution resumes immediately once approved"}
                          </span>
                          <div className={styles.actionGroup}>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSm} ${styles.btnPrimary}`}
                              disabled={
                                resolvingApprovalId ===
                                goal.pendingApproval.requestId
                              }
                              onClick={() =>
                                void handleResolveApproval(goal, "allow_once")
                              }
                            >
                              {zh ? "允许一次" : "Allow once"}
                            </button>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSm}`}
                              disabled={
                                resolvingApprovalId ===
                                goal.pendingApproval.requestId
                              }
                              onClick={() =>
                                void handleResolveApproval(
                                  goal,
                                  "allow_session",
                                )
                              }
                            >
                              {zh ? "本会话允许" : "Allow session"}
                            </button>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSm} ${styles.btnErrorSoft}`}
                              disabled={
                                resolvingApprovalId ===
                                goal.pendingApproval.requestId
                              }
                              onClick={() =>
                                void handleResolveApproval(goal, "deny")
                              }
                            >
                              {zh ? "拒绝" : "Deny"}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {/* Live Progress Strip when running */}
                    {isRunning && live ? (
                      <div className={styles.liveStrip}>
                        <div className={styles.liveStep}>
                          <span className={styles.spinner} aria-hidden="true" />
                          <span>
                            {latestStep
                              ? `${latestStep.label}${
                                  latestStep.detail
                                    ? ` · ${latestStep.detail}`
                                    : ""
                                }`
                              : live.streamText
                                ? zh
                                  ? "正在撰写最终交付内容…"
                                  : "Drafting final deliverable…"
                                : zh
                                  ? "正在启动本轮执行…"
                                  : "Starting scheduled run…"}
                          </span>
                        </div>
                        <div className={styles.actionGroup}>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSm} ${styles.btnTinted}`}
                            onClick={() => setHistoryGoalId(goal.id)}
                          >
                            {zh ? "实时进度" : "Live progress"}
                          </button>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSm} ${styles.btnErrorSoft}`}
                            onClick={() => void handleInterrupt(goal)}
                          >
                            {zh ? "停止" : "Stop"}
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {/* Degraded IM Delivery Warning */}
                    {!isRunning && deliveryFailed ? (
                      <div className={styles.degradedStrip}>
                        <span>
                          {zh
                            ? `内容已生成，但 IM 推送失败：${goal.lastDeliveryError ?? "通道暂不可达"}`
                            : `Output generated, but IM push failed: ${goal.lastDeliveryError ?? "Channel unreachable"}`}
                        </span>
                        <div className={styles.actionGroup}>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSm}`}
                            disabled={redeliveringRunId === goal.id}
                            onClick={() => void handleRedeliver(goal)}
                          >
                            {redeliveringRunId === goal.id
                              ? zh
                                ? "推送中…"
                                : "Redelivering…"
                              : zh
                                ? "重新推送"
                                : "Redeliver"}
                          </button>
                          {onOpenImSettings ? (
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                              onClick={onOpenImSettings}
                            >
                              {zh ? "检查通道" : "Check channel"}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {/* Execution Error Inset */}
                    {!isRunning &&
                    goal.status === "failed" &&
                    goal.lastError ? (
                      <div className={styles.errorInset}>
                        <span>{goal.lastError}</span>
                      </div>
                    ) : null}

                    {/* Clean Markdown-Stripped Latest Preview */}
                    {!isRunning && goal.lastSummary ? (
                      <div className={styles.previewInset}>
                        <div className={styles.previewHead}>
                          <span>{zh ? "最近一次输出" : "Latest output"}</span>
                          <span className={styles.previewMeta}>
                            {zh
                              ? `第 ${goal.turnsRun} / ${goal.maxTurns} 轮`
                              : `Run ${goal.turnsRun} / ${goal.maxTurns}`}
                            {goal.lastRunAt
                              ? ` · ${formatLocalDateTime(
                                  new Date(goal.lastRunAt),
                                  goal.timezone,
                                  zh,
                                  nowDate,
                                )}`
                              : ""}
                          </span>
                        </div>
                        <p className={styles.previewBody}>
                          {stripMarkdownPreview(goal.lastSummary)}
                        </p>
                      </div>
                    ) : null}

                    {/* Uniform Action Footer (omits disabled Run button while running) */}
                    <div className={styles.cardFooter}>
                      <div className={styles.actionGroup}>
                        {!isRunning ? (
                          goal.status === "active" ? (
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSm} ${styles.btnTinted}`}
                              disabled={isBusy}
                              onClick={() => void handleRunNow(goal)}
                            >
                              {zh ? "立即运行" : "Run now"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSm} ${styles.btnTinted}`}
                              disabled={isBusy}
                              onClick={async () => {
                                setGoalBusy(goal.id, true);
                                try {
                                  const goalApi = await commands;
                                  const updated = await goalApi.setStatus(
                                    goal.id,
                                    "active",
                                  );
                                  replaceGoal(updated);
                                } catch (err) {
                                  setError(
                                    err instanceof Error
                                      ? err.message
                                      : String(err),
                                  );
                                } finally {
                                  setGoalBusy(goal.id, false);
                                }
                              }}
                            >
                              {goal.status === "failed"
                                ? zh
                                  ? "恢复并启用"
                                  : "Re-enable"
                                : zh
                                  ? "恢复启用"
                                  : "Resume"}
                            </button>
                          )
                        ) : null}

                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                          onClick={() => openEditDrawer(goal)}
                        >
                          {zh ? "编辑" : "Edit"}
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                          onClick={() => setHistoryGoalId(goal.id)}
                        >
                          {zh ? "运行记录" : "History"}
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                          onClick={() => onOpenSession(goal)}
                        >
                          {zh ? "打开会话" : "Open chat"}
                        </button>
                      </div>

                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSm} ${
                          pendingDeleteId === goal.id
                            ? styles.btnErrorSoft
                            : styles.btnDangerGhost
                        }`}
                        disabled={isBusy}
                        onClick={() => void handleDelete(goal)}
                        aria-label={
                          pendingDeleteId === goal.id
                            ? zh
                              ? `确认删除「${goal.title}」`
                              : `Confirm delete ${goal.title}`
                            : zh
                              ? `删除「${goal.title}」`
                              : `Delete ${goal.title}`
                        }
                        title={
                          pendingDeleteId === goal.id
                            ? zh
                              ? "再次点击以永久删除"
                              : "Click again to delete"
                            : zh
                              ? "删除任务"
                              : "Delete automation"
                        }
                      >
                        {pendingDeleteId === goal.id ? (
                          zh ? (
                            "确认删除"
                          ) : (
                            "Confirm delete"
                          )
                        ) : (
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 16 16"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M3.5 4.5h9M6.2 4.5V3.3c0-.4.3-.8.8-.8h2c.5 0 .8.4.8.8v1.2M5 4.5l.5 8.2c0 .5.4.8.9.8h3.2c.5 0 .9-.3.9-.8l.5-8.2"
                              stroke="currentColor"
                              strokeWidth="1.35"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Create / Edit Slide-Over Drawer */}
      {editorMode !== "closed" ? (
        <div
          className={styles.backdrop}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) requestCloseEditor();
          }}
        >
          <div
            ref={editorDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="goals-editor-title"
            className={styles.drawer}
            onKeyDown={(e) => {
              focusTrapKeyDown(e, editorDrawerRef.current);
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSubmitEditor();
              }
            }}
          >
            <div className={styles.drawerHeader}>
              <div>
                <h2 id="goals-editor-title">
                  {editorMode === "edit"
                    ? zh
                      ? "编辑定时任务"
                      : "Edit Automation"
                    : zh
                      ? "新建定时任务"
                      : "New Automation"}
                </h2>
                <div className={styles.drawerSub}>
                  <span>
                    {zh
                      ? "按你选择的本地时区自动调度并推送交付物"
                      : "Runs automatically in your chosen local timezone"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                onClick={requestCloseEditor}
                aria-label={zh ? "关闭抽屉" : "Close drawer"}
              >
                ✕
              </button>
            </div>

            <form
              id="goals-editor-form"
              className={styles.drawerBody}
              onSubmit={(e) => void handleSubmitEditor(e)}
            >
              {/* Create-only Natural Language Quick-Fill Bar */}
              {editorMode === "create" ? (
                <div className={styles.nlBar}>
                  <div className={styles.nlInputRow}>
                    <input
                      type="text"
                      className={styles.nlInput}
                      value={nlInput}
                      onChange={(e) => setNlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleApplyNaturalInput();
                        }
                      }}
                      placeholder={
                        zh
                          ? "一句话快速填写：例如「每天美西 10:20 搜集今日要闻推送到 Telegram」"
                          : 'Quick fill: e.g. "Daily 9:00am Pacific news briefing to Telegram"'
                      }
                    />
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSm} ${styles.btnTinted}`}
                      onClick={handleApplyNaturalInput}
                      disabled={!nlInput.trim()}
                    >
                      {zh ? "解析填充" : "Parse"}
                    </button>
                  </div>
                  {nlMatchedNotes.length > 0 ? (
                    <div className={styles.nlFeedback}>
                      <span>
                        {zh ? "已识别：" : "Parsed: "}
                        {nlMatchedNotes.join(" · ")}
                      </span>
                      {nlUndoDraft ? (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                          onClick={() => {
                            setDraft(nlUndoDraft);
                            setNlUndoDraft(null);
                            setNlMatchedNotes([]);
                          }}
                        >
                          {zh ? "撤销填充" : "Undo"}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Legacy UTC Migration Banner in Edit Mode */}
              {editorMode === "edit" &&
              editingGoal?.cronExpr &&
              !editingGoal.timezone &&
              draft.timezone === "UTC" ? (
                <div className={styles.warnBanner}>
                  <span>
                    {zh
                      ? `此任务目前按 UTC 定时，夏令时切换时会偏移 1 小时。可一键转换为你的本地时区（${browserTz}）。`
                      : `This task currently runs on UTC and shifts during DST. Convert to ${browserTz} in one click.`}
                  </span>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSm}`}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        timezone: browserTz,
                        time: convertUtcTimeToTimezone(prev.time, browserTz),
                      }))
                    }
                  >
                    {zh ? "一键转为本地时间" : "Convert to local time"}
                  </button>
                </div>
              ) : null}

              {editorError ? (
                <div className={styles.errorBanner} role="alert">
                  {editorError}
                </div>
              ) : null}

              {/* Title */}
              <label className={styles.field}>
                <span className={styles.fieldLabel}>
                  <span>{zh ? "任务名称" : "Title"}</span>
                </span>
                <input
                  type="text"
                  className={styles.input}
                  value={draft.title}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder={
                    zh
                      ? "例如：每日股市与科技要闻简报"
                      : "e.g. Daily Markets & Tech Briefing"
                  }
                  required
                />
              </label>

              {/* Prompt */}
              <label className={styles.field}>
                <span className={styles.fieldLabel}>
                  <span>{zh ? "执行指令" : "Instructions"}</span>
                  <span className={styles.fieldHint}>
                    {zh
                      ? "每轮按此指令联网检索、分析或生成文件"
                      : "Executed automatically on every run"}
                  </span>
                </span>
                <textarea
                  className={styles.textarea}
                  rows={4}
                  value={draft.prompt}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, prompt: e.target.value }))
                  }
                  placeholder={
                    zh
                      ? "描述需要 Agent 自动完成的调研内容、格式要求或交付物（如 PDF / 简报）…"
                      : "Describe what the agent should research, summarize, or generate on each run…"
                  }
                  required
                />
              </label>

              {/* Execution Kind: Recurring vs Event Trigger vs Until-Done */}
              <div className={styles.field}>
                <span className={styles.fieldLabel}>
                  <span>{zh ? "运行方式" : "Execution mode"}</span>
                </span>
                <div className={styles.modePair}>
                  <button
                    type="button"
                    className={`${styles.modeCard} ${
                      draft.taskKind === "recurring"
                        ? styles.modeCardActive
                        : ""
                    }`}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        taskKind: "recurring",
                        maxTurns: prev.maxTurns < 10 ? 365 : prev.maxTurns,
                      }))
                    }
                  >
                    <div>
                      <span className={styles.modeCardTitle}>
                        {zh ? "定时循环" : "Recurring schedule"}
                      </span>
                      <span className={styles.modeCardSub}>
                        {zh
                          ? "按每天 / 每周 / 间隔触发"
                          : "Daily, weekly, or interval"}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    data-mode-trigger
                    className={`${styles.modeCard} ${
                      draft.taskKind === "trigger"
                        ? styles.modeCardActive
                        : ""
                    }`}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        taskKind: "trigger",
                        maxTurns: prev.maxTurns < 10 ? 365 : prev.maxTurns,
                      }))
                    }
                  >
                    <div>
                      <span className={styles.modeCardTitle}>
                        {zh ? "事件驱动" : "Event trigger"}
                      </span>
                      <span className={styles.modeCardSub}>
                        {zh
                          ? "邮件 / 日历 / IM / Webhook"
                          : "Mail, Calendar, IM, Webhook"}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    className={`${styles.modeCard} ${
                      draft.taskKind === "until-done"
                        ? styles.modeCardActive
                        : ""
                    }`}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        taskKind: "until-done",
                        maxTurns: prev.maxTurns > 50 ? 6 : prev.maxTurns,
                      }))
                    }
                  >
                    <div>
                      <span className={styles.modeCardTitle}>
                        {zh ? "持续目标" : "Run until done"}
                      </span>
                      <span className={styles.modeCardSub}>
                        {zh
                          ? "多轮自动推进直到完成"
                          : "Stops automatically when done"}
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Event-Driven Proactive Trigger Builder */}
              {draft.taskKind === "trigger" ? (
                <div className={styles.triggerPanel} data-trigger-panel>
                  <div className={styles.quickChipRow}>
                    {(
                      [
                        {
                          id: "calendar",
                          label: zh ? "日历会前 15 分钟" : "Calendar -15m",
                          apply: (prev: EditorDraft): EditorDraft => {
                            const cal = mcpConnectors.find((c) =>
                              /calendar/i.test(`${c.id} ${c.name}`),
                            );
                            return {
                              ...prev,
                              title:
                                prev.title ||
                                (zh ? "会前 15 分钟简报" : "Pre-meeting brief"),
                              prompt:
                                prev.prompt ||
                                (zh
                                  ? "为即将开始的会议整理 1 分钟会前简报：参会人背景、上次相关沟通要点与 3 条待确认事项。如无需提醒请仅回复 GOAL_NO_NOTIFY。"
                                  : "Prepare a 1-minute pre-meeting briefing with attendee context, relevant notes, and 3 agenda items. Reply GOAL_NO_NOTIFY if nothing actionable."),
                              triggerKind: "calendar_upcoming",
                              triggerConnectorId:
                                cal?.id ?? "google-calendar-mcp",
                              triggerLeadMins: 15,
                              triggerPollMins: 3,
                            };
                          },
                        },
                        {
                          id: "gmail",
                          label: zh ? "Gmail 重要新邮件" : "Gmail watcher",
                          apply: (prev: EditorDraft): EditorDraft => {
                            const gmail = mcpConnectors.find((c) =>
                              /gmail|mail/i.test(`${c.id} ${c.name}`),
                            );
                            return {
                              ...prev,
                              title:
                                prev.title ||
                                (zh ? "重要新邮件提醒" : "Important Gmail alert"),
                              prompt:
                                prev.prompt ||
                                (zh
                                  ? "阅读新收到的未读邮件，仅当涉及紧急事项、重要客户或需要我回复时整理摘要并给出回复草稿；普通广告或通知直接回复 GOAL_NO_NOTIFY 静默跳过。"
                                  : "Inspect new unread emails; summarize only urgent or actionable messages with a reply draft. Reply GOAL_NO_NOTIFY for newsletters or noise."),
                              triggerKind: "mcp_poll",
                              triggerConnectorId:
                                gmail?.id ?? "google-gmail-mcp",
                              triggerToolName:
                                gmail?.tools.find((t) =>
                                  /^(?:search_threads|list_messages|search_messages)$/i.test(
                                    t,
                                  ),
                                ) ?? "search_threads",
                              triggerArgsJson: JSON.stringify(
                                {
                                  query: "is:unread -category:promotions",
                                  pageSize: 15,
                                  view: "THREAD_VIEW_MINIMAL",
                                },
                                null,
                                2,
                              ),
                              triggerPollMins: 5,
                            };
                          },
                        },
                        {
                          id: "github",
                          label: zh ? "GitHub 动态监控" : "GitHub monitor",
                          apply: (prev: EditorDraft): EditorDraft => {
                            const gh = mcpConnectors.find((c) =>
                              /github/i.test(`${c.id} ${c.name}`),
                            );
                            return {
                              ...prev,
                              title:
                                prev.title ||
                                (zh ? "GitHub PR / CI 监控" : "GitHub PR/CI watcher"),
                              prompt:
                                prev.prompt ||
                                (zh
                                  ? "分析最新变更的 GitHub PR、Issue 或失败的 CI，给出核心原因与修复建议；无重要变化回复 GOAL_NO_NOTIFY。"
                                  : "Inspect newly updated GitHub PRs, issues, or failing checks and suggest next actions. Reply GOAL_NO_NOTIFY if nothing requires attention."),
                              triggerKind: "mcp_poll",
                              triggerConnectorId: gh?.id ?? "github-mcp",
                              triggerToolName:
                                gh?.tools.find((t) =>
                                  /^(?:list_pull_requests|list_issues|list_notifications)$/i.test(
                                    t,
                                  ),
                                ) ?? "list_pull_requests",
                              triggerArgsJson: JSON.stringify(
                                {
                                  owner: "octos-org",
                                  repo: "octospace",
                                  state: "open",
                                  sort: "created",
                                  direction: "desc",
                                  perPage: 10,
                                },
                                null,
                                2,
                              ),
                              triggerPollMins: 5,
                            };
                          },
                        },
                        {
                          id: "im",
                          label: zh ? "IM @/关键词监听" : "IM watcher",
                          apply: (prev: EditorDraft): EditorDraft => ({
                            ...prev,
                            title:
                              prev.title ||
                              (zh ? "IM 群聊紧急关键词监听" : "IM urgent keyword watcher"),
                            prompt:
                              prev.prompt ||
                              (zh
                                ? "针对触发本次监听的群聊消息，先核实相关背景并给出精炼处理建议。若误触发请回复 GOAL_NO_NOTIFY。"
                                : "Analyze the triggering IM message, gather context, and propose a concise response. Reply GOAL_NO_NOTIFY on false positives."),
                            triggerKind: "im_event",
                            triggerImChannelId:
                              prev.triggerImChannelId ||
                              channels[0]?.id ||
                              "",
                            triggerImOnMention: true,
                            triggerImKeywords: zh
                              ? "紧急, 线上故障, 报警"
                              : "urgent, outage, alert",
                          }),
                        },
                        {
                          id: "webhook",
                          label: zh ? "Webhook 回调" : "Webhook",
                          apply: (prev: EditorDraft): EditorDraft => ({
                            ...prev,
                            title:
                              prev.title ||
                              (zh ? "Webhook 自动响应" : "Webhook responder"),
                            prompt:
                              prev.prompt ||
                              (zh
                                ? "解析收到的 Webhook 事件载荷，提炼关键变化并汇报处理建议；无需通知时回复 GOAL_NO_NOTIFY。"
                                : "Parse the incoming webhook event payload, highlight key changes, and report next steps. Reply GOAL_NO_NOTIFY if quiet."),
                            triggerKind: "webhook",
                            triggerWebhookProvider: "github",
                            triggerWebhookEvents: "pull_request, workflow_run",
                          }),
                        },
                      ] as const
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={styles.quickTplChip}
                        onClick={() => setDraft((prev) => preset.apply(prev))}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className={styles.seg5} role="group">
                    {(
                      [
                        ["calendar_upcoming", zh ? "日历会前" : "Calendar"],
                        ["mcp_poll", zh ? "MCP 轮询" : "MCP Poll"],
                        ["im_event", zh ? "IM 监听" : "IM Event"],
                        ["webhook", "Webhook"],
                        ["run_at", zh ? "单次定时" : "Run At"],
                      ] as const
                    ).map(([kind, label]) => (
                      <button
                        key={kind}
                        type="button"
                        className={`${styles.segBtn} ${
                          draft.triggerKind === kind ? styles.segBtnActive : ""
                        }`}
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, triggerKind: kind }))
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <datalist id="octos-goal-mcp-connectors">
                    {mcpConnectors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </datalist>

                  {draft.triggerKind === "calendar_upcoming" ? (
                    <>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>
                          <span>{zh ? "日历 MCP 连接器" : "Calendar MCP connector"}</span>
                        </span>
                        <input
                          type="text"
                          list="octos-goal-mcp-connectors"
                          className={styles.input}
                          value={draft.triggerConnectorId}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              triggerConnectorId: e.target.value,
                            }))
                          }
                          placeholder="google-calendar-mcp"
                        />
                      </label>
                      <div className={styles.triggerRow2}>
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>
                            <span>{zh ? "会前提前（分钟）" : "Lead time (min)"}</span>
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={180}
                            className={`${styles.input} ${styles.mono}`}
                            value={draft.triggerLeadMins}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                triggerLeadMins: Math.max(
                                  1,
                                  Number.parseInt(e.target.value, 10) || 15,
                                ),
                              }))
                            }
                          />
                        </label>
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>
                            <span>{zh ? "零成本巡检间隔（分钟）" : "Zero-LLM poll (min)"}</span>
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={60}
                            className={`${styles.input} ${styles.mono}`}
                            value={draft.triggerPollMins}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                triggerPollMins: Math.max(
                                  1,
                                  Number.parseInt(e.target.value, 10) || 3,
                                ),
                              }))
                            }
                          />
                        </label>
                      </div>
                    </>
                  ) : null}

                  {draft.triggerKind === "mcp_poll" ? (
                    <>
                      <div className={styles.triggerRow2}>
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>
                            <span>{zh ? "MCP 连接器" : "MCP connector"}</span>
                          </span>
                          <input
                            type="text"
                            list="octos-goal-mcp-connectors"
                            className={styles.input}
                            value={draft.triggerConnectorId}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                triggerConnectorId: e.target.value,
                              }))
                            }
                            placeholder="google-gmail-mcp"
                          />
                        </label>
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>
                            <span>{zh ? "轮询工具名" : "MCP tool name"}</span>
                          </span>
                          <input
                            type="text"
                            className={`${styles.input} ${styles.mono}`}
                            value={draft.triggerToolName}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                triggerToolName: e.target.value,
                              }))
                            }
                            placeholder="list_messages"
                          />
                        </label>
                      </div>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>
                          <span>{zh ? "工具参数（JSON）" : "Tool arguments (JSON)"}</span>
                        </span>
                        <textarea
                          className={`${styles.textarea} ${styles.mono}`}
                          rows={2}
                          value={draft.triggerArgsJson}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              triggerArgsJson: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <div className={styles.triggerRow2}>
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>
                            <span>{zh ? "关键字过滤（可选）" : "Match contains (optional)"}</span>
                          </span>
                          <input
                            type="text"
                            className={styles.input}
                            value={draft.triggerMatchContains}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                triggerMatchContains: e.target.value,
                              }))
                            }
                            placeholder={zh ? "仅命中时唤醒模型" : "Wake only on match"}
                          />
                        </label>
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>
                            <span>{zh ? "轮询间隔（分钟）" : "Poll interval (min)"}</span>
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={1440}
                            className={`${styles.input} ${styles.mono}`}
                            value={draft.triggerPollMins}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                triggerPollMins: Math.max(
                                  1,
                                  Number.parseInt(e.target.value, 10) || 5,
                                ),
                              }))
                            }
                          />
                        </label>
                      </div>
                    </>
                  ) : null}

                  {draft.triggerKind === "im_event" ? (
                    <>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>
                          <span>{zh ? "监听的 IM 通道" : "Watched IM channel"}</span>
                        </span>
                        <select
                          className={styles.select}
                          value={draft.triggerImChannelId}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              triggerImChannelId: e.target.value,
                            }))
                          }
                        >
                          <option value="">
                            {zh ? "请选择通道…" : "Select channel…"}
                          </option>
                          {channels.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              {ch.name} ({providerShortName(ch.provider, zh)})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={styles.checkboxRow}>
                        <input
                          type="checkbox"
                          checked={draft.triggerImOnMention}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              triggerImOnMention: e.target.checked,
                            }))
                          }
                        />
                        <span>
                          {zh
                            ? "有人 @ 机器人时自动唤醒"
                            : "Trigger when the bot is @mentioned"}
                        </span>
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>
                          <span>{zh ? "触发关键词（逗号分隔）" : "Keywords (comma-separated)"}</span>
                        </span>
                        <input
                          type="text"
                          className={styles.input}
                          value={draft.triggerImKeywords}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              triggerImKeywords: e.target.value,
                            }))
                          }
                          placeholder={zh ? "紧急, 故障, 报价" : "urgent, outage, invoice"}
                        />
                      </label>
                    </>
                  ) : null}

                  {draft.triggerKind === "webhook" ? (
                    <>
                      <div className={styles.triggerRow2}>
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>
                            <span>{zh ? "Webhook 来源" : "Provider"}</span>
                          </span>
                          <select
                            className={styles.select}
                            value={draft.triggerWebhookProvider}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                triggerWebhookProvider: e.target.value,
                              }))
                            }
                          >
                            <option value="generic">
                              {zh ? "通用 JSON Webhook" : "Generic JSON"}
                            </option>
                            <option value="github">
                              GitHub (X-Hub-Signature-256)
                            </option>
                            <option value="linear">Linear</option>
                          </select>
                        </label>
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>
                            <span>{zh ? "事件过滤（可选）" : "Event filter (optional)"}</span>
                          </span>
                          <input
                            type="text"
                            className={styles.input}
                            value={draft.triggerWebhookEvents}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                triggerWebhookEvents: e.target.value,
                              }))
                            }
                            placeholder="pull_request, workflow_run"
                          />
                        </label>
                      </div>
                      <span className={styles.fieldHint}>
                        {zh
                          ? "保存后会自动生成带独立密钥的 POST /api/goals/webhook/{id}/{secret} 地址。"
                          : "A signed POST /api/goals/webhook/{id}/{secret} endpoint will be generated on save."}
                      </span>
                    </>
                  ) : null}

                  {draft.triggerKind === "run_at" ? (
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>
                        <span>{zh ? "指定一次性执行时间" : "One-shot run date & time"}</span>
                      </span>
                      <input
                        type="datetime-local"
                        className={`${styles.input} ${styles.mono}`}
                        value={draft.triggerRunAtLocal}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            triggerRunAtLocal: e.target.value,
                          }))
                        }
                      />
                    </label>
                  ) : null}

                  <span className={styles.fieldHint}>
                    {zh
                      ? "零空闲 Token：巡检无新变化时不调用模型；提示词中可要求无重要变化时回复 GOAL_NO_NOTIFY 静默跳过推送。"
                      : "Zero idle tokens: LLM only wakes on new events. Instruct the agent to reply GOAL_NO_NOTIFY to suppress noisy notifications."}
                  </span>
                </div>
              ) : null}

              {/* Recurring Schedule Builder */}
              {draft.taskKind === "recurring" ? (
                <div className={styles.field}>
                  <span className={styles.fieldLabel}>
                    <span>
                      {zh ? "触发频率与本地时区" : "Schedule & timezone"}
                    </span>
                  </span>

                  <div className={styles.seg5} role="group">
                    {(
                      [
                        ["daily", zh ? "每天" : "Daily"],
                        ["weekdays", zh ? "工作日" : "Weekdays"],
                        ["weekly", zh ? "每周" : "Weekly"],
                        ["interval", zh ? "间隔" : "Interval"],
                        ["cron", "Cron"],
                      ] as const
                    ).map(([freq, label]) => (
                      <button
                        key={freq}
                        type="button"
                        className={`${styles.segBtn} ${
                          draft.frequency === freq ? styles.segBtnActive : ""
                        }`}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            frequency: freq,
                            customCron:
                              freq === "cron" && computedCronExpr
                                ? computedCronExpr
                                : prev.customCron,
                          }))
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {draft.frequency === "daily" ||
                  draft.frequency === "weekdays" ||
                  draft.frequency === "weekly" ? (
                    <>
                      <div className={styles.timeTzGrid}>
                        <input
                          type="time"
                          className={`${styles.input} ${styles.mono}`}
                          value={draft.time}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              time: e.target.value || "09:00",
                            }))
                          }
                          aria-label={zh ? "触发时间" : "Trigger time"}
                        />
                        <select
                          className={styles.select}
                          value={draft.timezone}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              timezone: e.target.value,
                            }))
                          }
                          aria-label={zh ? "时区" : "Timezone"}
                        >
                          {tzOptions.map((tz) => (
                            <option key={tz.id} value={tz.id}>
                              {zh ? tz.labelZh : tz.labelEn}
                            </option>
                          ))}
                        </select>
                      </div>

                      {draft.frequency === "weekly" ? (
                        <div
                          className={styles.dayPills}
                          role="group"
                          aria-label={zh ? "选择星期" : "Select weekdays"}
                        >
                          {WEEKDAY_ORDER.map((day) => {
                            const selected = draft.weekdays.includes(day);
                            return (
                              <button
                                key={day}
                                type="button"
                                aria-pressed={selected}
                                className={`${styles.dayPill} ${
                                  selected ? styles.dayPillSelected : ""
                                }`}
                                onClick={() =>
                                  setDraft((prev) => {
                                    const has = prev.weekdays.includes(day);
                                    const nextDays = has
                                      ? prev.weekdays.filter((d) => d !== day)
                                      : [...prev.weekdays, day];
                                    return {
                                      ...prev,
                                      weekdays:
                                        nextDays.length > 0 ? nextDays : [day],
                                    };
                                  })
                                }
                              >
                                {zh
                                  ? WEEKDAY_LABELS_ZH[day]
                                  : WEEKDAY_LABELS_EN[day]}
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </>
                  ) : null}

                  {draft.frequency === "interval" ? (
                    <>
                      <div className={styles.intervalRow}>
                        <span>{zh ? "每隔" : "Every"}</span>
                        <input
                          type="number"
                          min={1}
                          max={720}
                          className={`${styles.input} ${styles.mono} ${styles.intervalNumInput}`}
                          value={draft.intervalValue}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              intervalValue: Math.max(
                                1,
                                Number.parseInt(e.target.value, 10) || 1,
                              ),
                            }))
                          }
                        />
                        <select
                          className={`${styles.select} ${styles.intervalUnitSelect}`}
                          value={draft.intervalUnit}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              intervalUnit: e.target.value as
                                "minutes" | "hours",
                            }))
                          }
                        >
                          <option value="minutes">
                            {zh ? "分钟" : "minutes"}
                          </option>
                          <option value="hours">{zh ? "小时" : "hours"}</option>
                        </select>
                      </div>
                      <div className={styles.quickChipRow}>
                        {(
                          [
                            [30, "minutes", zh ? "30 分钟" : "30m"],
                            [1, "hours", zh ? "1 小时" : "1h"],
                            [2, "hours", zh ? "2 小时" : "2h"],
                            [6, "hours", zh ? "6 小时" : "6h"],
                          ] as const
                        ).map(([val, unit, label]) => (
                          <button
                            key={label}
                            type="button"
                            className={styles.quickTplChip}
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                intervalValue: val,
                                intervalUnit: unit,
                              }))
                            }
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : null}

                  {draft.frequency === "cron" ? (
                    <div className={styles.timeTzGrid}>
                      <input
                        type="text"
                        className={`${styles.input} ${styles.mono}`}
                        value={draft.customCron}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            customCron: e.target.value,
                          }))
                        }
                        placeholder="20 10 * * *"
                        aria-label="Cron expression"
                      />
                      <select
                        className={styles.select}
                        value={draft.timezone}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            timezone: e.target.value,
                          }))
                        }
                      >
                        {tzOptions.map((tz) => (
                          <option key={tz.id} value={tz.id}>
                            {zh ? tz.labelZh : tz.labelEn}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  {/* Next 3 Runs Preview */}
                  {cronValidationError ? (
                    <div className={styles.errorBanner}>
                      {cronValidationError}
                    </div>
                  ) : upcomingPreviewRuns.length > 0 ? (
                    <div className={styles.schedulePreview}>
                      <span>
                        {zh ? "接下来 3 次：" : "Next 3 runs: "}
                        <span className={styles.mono}>
                          {upcomingPreviewRuns
                            .map((dt) =>
                              formatLocalDateTime(
                                dt,
                                draft.frequency === "interval"
                                  ? browserTz
                                  : draft.timezone,
                                zh,
                              ),
                            )
                            .join(" · ")}
                        </span>
                      </span>
                      {draft.frequency !== "interval" ? (
                        <span className={styles.dstTag}>
                          {shortTzLabel(draft.timezone)} ·{" "}
                          {zh ? "自动适配夏令时" : "DST-aware"}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* IM Delivery Panel */}
              <div className={styles.imPanel}>
                <div className={styles.imPanelHead}>
                  <div>
                    <span className={styles.modeCardTitle}>
                      {zh ? "完成后自动推送到 IM" : "Deliver results to IM"}
                    </span>
                    <span className={styles.modeCardSub}>
                      {zh
                        ? "将 Markdown 摘要与生成的 PDF / 文档附件直发到手机"
                        : "Send summaries and generated attachments straight to your chat"}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.deliverToIm}
                    aria-label={zh ? "开启 IM 自动推送" : "Enable IM delivery"}
                    className={`${styles.switch} ${
                      draft.deliverToIm ? styles.switchOn : ""
                    }`}
                    onClick={() =>
                      setDraft((prev) => {
                        const nextOn = !prev.deliverToIm;
                        const fallbackCh =
                          channels.find((c) => isChannelOnline(c)) ??
                          channels[0] ??
                          null;
                        return {
                          ...prev,
                          deliverToIm: nextOn,
                          deliveryChannelId:
                            nextOn && !prev.deliveryChannelId && fallbackCh
                              ? fallbackCh.id
                              : prev.deliveryChannelId,
                          deliveryChatId:
                            nextOn &&
                            !prev.deliveryChatId &&
                            fallbackCh?.recent_chats?.[0]?.chat_id
                              ? fallbackCh.recent_chats[0].chat_id
                              : prev.deliveryChatId,
                        };
                      })
                    }
                  >
                    <span className={styles.switchThumb} />
                  </button>
                </div>

                {draft.deliverToIm ? (
                  channels.length === 0 ? (
                    <div className={styles.warnBanner}>
                      <span>
                        {zh
                          ? "还没有配置任何 IM 通道（Telegram / 飞书 / 微信）。"
                          : "No IM channels configured yet."}
                      </span>
                      {onOpenImSettings ? (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSm}`}
                          onClick={onOpenImSettings}
                        >
                          {zh ? "去配置 IM →" : "Setup IM →"}
                        </button>
                      ) : null}
                    </div>
                  ) : (
                    <>
                      <div className={styles.channelGrid}>
                        {channels.map((ch) => {
                          const online = isChannelOnline(ch);
                          const selected = draft.deliveryChannelId === ch.id;
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              className={`${styles.channelCard} ${
                                selected ? styles.channelCardSelected : ""
                              } ${!online ? styles.channelCardOffline : ""}`}
                              onClick={() => {
                                setTestPushStatus(null);
                                setDraft((prev) => ({
                                  ...prev,
                                  deliveryChannelId: ch.id,
                                  deliveryChatId:
                                    ch.recent_chats?.[0]?.chat_id ?? "",
                                }));
                              }}
                            >
                              <span className={styles.metaItem}>
                                <ImProviderBadgeIcon provider={ch.provider} />
                                <span>{ch.name}</span>
                              </span>
                              <span
                                className={`${styles.dot} ${
                                  online ? styles.dotGreen : styles.dotMuted
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>

                      {selectedEditorChannel ? (
                        <div className={styles.field}>
                          <span className={styles.fieldLabel}>
                            <span>{zh ? "推送目标会话" : "Target chat"}</span>
                            <span className={styles.fieldHint}>
                              {zh
                                ? "留空则自动发给最近活跃会话"
                                : "Leave blank for most recent chat"}
                            </span>
                          </span>
                          <div className={styles.chatComboRow}>
                            <input
                              type="text"
                              list="octos-goal-chat-options"
                              className={styles.input}
                              value={draft.deliveryChatId}
                              onChange={(e) => {
                                setTestPushStatus(null);
                                setDraft((prev) => ({
                                  ...prev,
                                  deliveryChatId: e.target.value,
                                }));
                              }}
                              placeholder={
                                selectedEditorChannel.recent_chats?.[0]?.chat_id
                                  ? `${
                                      selectedEditorChannel.recent_chats[0]
                                        .title ??
                                      selectedEditorChannel.recent_chats[0]
                                        .last_sender_name ??
                                      ""
                                    } (${selectedEditorChannel.recent_chats[0].chat_id})`
                                  : zh
                                    ? "输入 Chat ID 或从最近会话选择"
                                    : "Enter Chat ID or pick a recent chat"
                              }
                            />
                            <datalist id="octos-goal-chat-options">
                              {(selectedEditorChannel.recent_chats ?? []).map(
                                (chat) => (
                                  <option
                                    key={chat.chat_id}
                                    value={chat.chat_id}
                                  >
                                    {chat.title ||
                                      chat.last_sender_name ||
                                      chat.chat_id}
                                  </option>
                                ),
                              )}
                            </datalist>

                            {imCommands ? (
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnSm}`}
                                disabled={testPushBusy}
                                onClick={() => void handleTestImPush()}
                              >
                                {testPushBusy
                                  ? zh
                                    ? "发送中…"
                                    : "Sending…"
                                  : zh
                                    ? "测试推送"
                                    : "Test push"}
                              </button>
                            ) : null}
                          </div>

                          {testPushStatus ? (
                            <span
                              className={
                                testPushStatus.kind === "ok"
                                  ? styles.testPushOk
                                  : styles.testPushErr
                              }
                            >
                              {testPushStatus.text}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </>
                  )
                ) : null}
              </div>

              {/* Collapsed Advanced Settings Accordion */}
              <div>
                <button
                  type="button"
                  className={styles.accordionBtn}
                  aria-expanded={advancedOpen}
                  onClick={() => setAdvancedOpen((v) => !v)}
                >
                  <span>
                    {zh
                      ? `高级设置 · 轮数上限 ${draft.maxTurns} · 工作区 ${workspaceDisplay}`
                      : `Advanced · Max runs ${draft.maxTurns} · ${workspaceDisplay}`}
                  </span>
                  <span>{advancedOpen ? "⌃" : "⌄"}</span>
                </button>
                {advancedOpen ? (
                  <div className={styles.accordionBody}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>
                        <span>{zh ? "最大执行轮数" : "Max runs"}</span>
                        <span className={styles.fieldHint}>
                          {draft.taskKind === "recurring"
                            ? zh
                              ? "循环任务默认 365 轮"
                              : "Defaults to 365 for recurring"
                            : zh
                              ? "持续目标默认 6 轮"
                              : "Defaults to 6 for goals"}
                        </span>
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        className={`${styles.input} ${styles.mono}`}
                        value={draft.maxTurns}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            maxTurns: Math.max(
                              1,
                              Number.parseInt(e.target.value, 10) || 1,
                            ),
                          }))
                        }
                      />
                    </label>
                    <div className={styles.fieldHint}>
                      {zh
                        ? `执行权限：自动继承所选 IM 通道权限（支持定时联网检索与文档生成） · 工作区：${workspaceDisplay}`
                        : `Permissions: inherits selected IM channel permissions for unattended web & file runs · Workspace: ${workspaceDisplay}`}
                    </div>
                  </div>
                ) : null}
              </div>
            </form>

            <div className={styles.drawerFooter}>
              {confirmDiscard ? (
                <div className={styles.dirtyBar}>
                  <span>
                    {zh
                      ? "当前有未保存的修改，确定放弃并关闭？"
                      : "You have unsaved changes. Discard them?"}
                  </span>
                  <div className={styles.actionGroup}>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSm}`}
                      onClick={() => setConfirmDiscard(false)}
                    >
                      {zh ? "继续编辑" : "Keep editing"}
                    </button>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSm} ${styles.btnErrorSoft}`}
                      onClick={forceCloseEditor}
                    >
                      {zh ? "放弃修改" : "Discard"}
                    </button>
                  </div>
                </div>
              ) : null}

              <div className={styles.drawerFooterRow}>
                <span className={styles.fieldHint}>⌘ + Enter</span>
                <div className={styles.actionGroup}>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={requestCloseEditor}
                    disabled={editorSaving}
                  >
                    {zh ? "取消" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    form="goals-editor-form"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    disabled={editorSaving || Boolean(cronValidationError)}
                  >
                    {editorSaving
                      ? zh
                        ? "保存中…"
                        : "Saving…"
                      : editorMode === "edit"
                        ? zh
                          ? "保存修改"
                          : "Save changes"
                        : zh
                          ? "创建并启用"
                          : "Create & enable"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Live Progress & Run History Slide-Over Drawer */}
      {historyGoal ? (
        <div
          className={styles.backdrop}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHistoryGoalId(null);
          }}
        >
          <div
            ref={historyDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="goals-history-title"
            className={`${styles.drawer} ${styles.drawerWide}`}
            onKeyDown={(e) => focusTrapKeyDown(e, historyDrawerRef.current)}
          >
            <div className={styles.drawerHeader}>
              <div>
                <h2 id="goals-history-title">{historyGoal.title}</h2>
                <div className={styles.drawerSub}>
                  <span>
                    {formatScheduleHuman(
                      historyGoal.cronExpr,
                      historyGoal.intervalSecs,
                      historyGoal.timezone,
                      zh,
                      historyGoal.trigger,
                    )}
                  </span>
                  {historyGoal.deliveryChannelId ? (
                    <span>
                      ·{" "}
                      {resolveRecipientLabel(
                        historyGoal.deliveryChannelId,
                        historyGoal.deliveryChatId,
                      )}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className={styles.actionGroup}>
                {liveRuns[historyGoal.id] ? (
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSm} ${styles.btnTinted}`}
                    disabled
                  >
                    {zh ? "执行中…" : "Running…"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSm} ${styles.btnTinted}`}
                    disabled={busyGoalIds.has(historyGoal.id)}
                    onClick={() => void handleRunNow(historyGoal)}
                  >
                    {zh ? "立即运行" : "Run now"}
                  </button>
                )}
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                  onClick={() => setHistoryGoalId(null)}
                  aria-label={zh ? "关闭历史抽屉" : "Close history drawer"}
                >
                  ✕
                </button>
              </div>
            </div>

            <div className={styles.drawerBody}>
              {/* Active Live Execution Panel */}
              {liveRuns[historyGoal.id] ? (
                <section className={styles.livePanel}>
                  <div className={styles.livePanelHead}>
                    <div className={styles.liveStep}>
                      <span className={styles.spinner} aria-hidden="true" />
                      <strong>
                        {zh
                          ? `本轮正在执行 · 已耗时 ${Math.max(
                              1,
                              Math.round(
                                (nowMs - liveRuns[historyGoal.id]!.startedAt) /
                                  1000,
                              ),
                            )}s`
                          : `Running now · ${Math.max(
                              1,
                              Math.round(
                                (nowMs - liveRuns[historyGoal.id]!.startedAt) /
                                  1000,
                              ),
                            )}s`}
                      </strong>
                    </div>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSm} ${styles.btnErrorSoft}`}
                      onClick={() => void handleInterrupt(historyGoal)}
                    >
                      {zh ? "停止执行" : "Stop"}
                    </button>
                  </div>

                  {liveRuns[historyGoal.id]!.steps.length > 0 ? (
                    <div className={styles.stepList}>
                      {liveRuns[historyGoal.id]!.steps.map((step) => (
                        <div key={step.id} className={styles.stepRow}>
                          <div className={styles.stepLeft}>
                            <span
                              className={`${styles.dot} ${
                                step.status === "running"
                                  ? `${styles.dotBlue} ${styles.dotPulse}`
                                  : step.status === "error"
                                    ? styles.dotRed
                                    : styles.dotGreen
                              }`}
                            />
                            <span className={styles.stepTag}>{step.label}</span>
                            {step.detail ? (
                              <span className={styles.kpiSub}>
                                {step.detail}
                              </span>
                            ) : null}
                          </div>
                          <span className={styles.previewMeta}>
                            {step.finishedAt
                              ? `${Math.max(
                                  1,
                                  Math.round(
                                    (step.finishedAt - step.startedAt) / 1000,
                                  ),
                                )}s`
                              : zh
                                ? "进行中"
                                : "Running"}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {liveRuns[historyGoal.id]!.streamText ? (
                    <div className={styles.liveStreamBox}>
                      {stripMarkdownPreview(
                        liveRuns[historyGoal.id]!.streamText,
                        600,
                      )}
                    </div>
                  ) : null}
                </section>
              ) : null}

              {/* Reactive History Header bound directly to runs.length */}
              <div className={styles.sectionHead}>
                <span className={styles.sectionTitle}>
                  {zh
                    ? `历史执行记录（${runs.length}）`
                    : `Run history (${runs.length})`}
                </span>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSm} ${styles.btnGhost}`}
                  onClick={() => void loadRunsForGoal(historyGoal.id, true)}
                  disabled={runsLoading}
                >
                  {zh ? "刷新" : "Refresh"}
                </button>
              </div>

              {runsError ? (
                <div className={styles.errorBanner}>{runsError}</div>
              ) : null}

              {runsLoading && runs.length === 0 ? (
                <div className={styles.filterEmpty}>
                  <span>{zh ? "正在加载执行记录…" : "Loading runs…"}</span>
                </div>
              ) : runs.length === 0 ? (
                <div className={styles.filterEmpty}>
                  <span>
                    {zh
                      ? "还没有历史执行记录，点击上方「立即运行」立即验证一次。"
                      : 'No recorded runs yet. Click "Run now" above to trigger a test run.'}
                  </span>
                </div>
              ) : (
                runs.map((run) => {
                  const expanded = expandedRunIds.has(run.id);
                  const runPillClass =
                    run.status === "succeeded"
                      ? styles.pillScheduled
                      : run.status === "running"
                        ? styles.pillRunning
                        : run.status === "failed"
                          ? styles.pillFailed
                          : styles.pillPaused;
                  const runStatusText =
                    run.status === "succeeded"
                      ? zh
                        ? "成功"
                        : "Succeeded"
                      : run.status === "running"
                        ? zh
                          ? "执行中"
                          : "Running"
                        : run.status === "failed"
                          ? zh
                            ? "失败"
                            : "Failed"
                          : zh
                            ? "已取消"
                            : "Cancelled";

                  return (
                    <article key={run.id} className={styles.runCard}>
                      <button
                        type="button"
                        className={styles.runHeadBtn}
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedRunIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(run.id)) next.delete(run.id);
                            else next.add(run.id);
                            return next;
                          })
                        }
                      >
                        <div className={styles.runMeta}>
                          <span aria-hidden="true">{expanded ? "⌄" : "›"}</span>
                          <strong className={styles.mono}>
                            #{run.turnNumber}
                          </strong>
                          <span
                            className={`${styles.statusPill} ${runPillClass}`}
                          >
                            {runStatusText}
                          </span>
                          <span className={styles.previewMeta}>
                            {formatLocalDateTime(
                              new Date(run.startedAt),
                              historyGoal.timezone,
                              zh,
                              nowDate,
                            )}
                          </span>
                        </div>
                        <div className={styles.runMeta}>
                          <span className={styles.previewMeta}>
                            {formatDurationMs(run.startedAt, run.finishedAt)}
                          </span>
                          {isDeliveredStatus(run.deliveryStatus) ? (
                            <span
                              className={`${styles.statusPill} ${styles.pillScheduled}`}
                            >
                              {zh ? "IM 已推送" : "IM delivered"}
                            </span>
                          ) : run.deliveryStatus === "skipped" ? (
                            <span
                              className={`${styles.statusPill} ${styles.pillPaused}`}
                            >
                              {zh ? "无变化已跳过" : "Skipped"}
                            </span>
                          ) : run.deliveryStatus === "failed" ? (
                            <span
                              className={`${styles.statusPill} ${styles.pillWarn}`}
                            >
                              {zh ? "推送失败" : "Push failed"}
                            </span>
                          ) : null}
                        </div>
                      </button>

                      {expanded ? (
                        <>
                          {run.error ? (
                            <div className={styles.errorInset}>
                              <span>{run.error}</span>
                            </div>
                          ) : null}

                          {run.deliveryStatus === "failed" ? (
                            <div className={styles.degradedStrip}>
                              <span>
                                {zh
                                  ? `IM 推送失败：${run.deliveryError ?? "未知错误"}`
                                  : `IM delivery failed: ${run.deliveryError ?? "Unknown error"}`}
                              </span>
                            </div>
                          ) : null}

                          {run.outputText || run.summary ? (
                            <div className={styles.runOutput}>
                              {run.outputText ?? run.summary}
                            </div>
                          ) : null}

                          {run.deliverables.length > 0 ? (
                            <div className={styles.fileChips}>
                              {run.deliverables.map((file) => (
                                <button
                                  key={file.handle}
                                  type="button"
                                  className={styles.fileChip}
                                  onClick={() => onOpenSession(historyGoal)}
                                >
                                  <span>{file.filename}</span>
                                  {file.sizeBytes ? (
                                    <span className={styles.fileSize}>
                                      {formatBytes(file.sizeBytes)}
                                    </span>
                                  ) : null}
                                </button>
                              ))}
                            </div>
                          ) : null}

                          <div className={styles.actionGroup}>
                            {historyGoal.deliveryChannelId &&
                            (run.outputText || run.summary) ? (
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnSm}`}
                                disabled={redeliveringRunId === run.id}
                                onClick={() =>
                                  void handleRedeliver(historyGoal, run.id)
                                }
                              >
                                {redeliveringRunId === run.id
                                  ? zh
                                    ? "推送中…"
                                    : "Sending…"
                                  : zh
                                    ? "重新推送到 IM"
                                    : "Redeliver to IM"}
                              </button>
                            ) : null}

                            {run.status === "failed" ? (
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnSm} ${styles.btnTinted}`}
                                disabled={Boolean(liveRuns[historyGoal.id])}
                                onClick={() => void handleRunNow(historyGoal)}
                              >
                                {zh ? "重试本轮" : "Retry run"}
                              </button>
                            ) : null}
                          </div>
                        </>
                      ) : null}
                    </article>
                  );
                })
              )}
            </div>

            <div className={styles.drawerFooter}>
              <div className={styles.drawerFooterRow}>
                <button
                  type="button"
                  className={styles.btn}
                  onClick={() => openEditDrawer(historyGoal)}
                >
                  {zh ? "编辑任务" : "Edit automation"}
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  onClick={() => onOpenSession(historyGoal)}
                >
                  {zh ? "打开完整会话" : "Open full session"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
