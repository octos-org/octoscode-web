import type { Goal, GoalDraft, GoalTrigger } from "@octos-org/octospace-client/goals";
import type { ImChannelView } from "@octos-org/octospace-client/im-channels";
import { detectBrowserTimezone } from "../goals/goal-schedule.ts";

export type OctoAppCategory = "all" | "dev" | "workspace" | "im" | "briefing";

export type OctoAppIconKind =
  | "github-pr"
  | "calendar"
  | "mail"
  | "webhook"
  | "im"
  | "news"
  | "trend"
  | "doc";

export type OctoAppAccent = "blue" | "green" | "orange" | "purple";

export interface OctoAppConnectorInfo {
  id: string;
  name: string;
  status?: string;
  enabled?: boolean;
  tools: string[];
}

export interface OctoAppMcpRequirement {
  /** Regex matched against connector `id` and `name`. */
  match: RegExp;
  labelZh: string;
  labelEn: string;
  fallbackConnectorId: string;
  required: boolean;
}

export interface OctoAppField {
  key: string;
  kind: "text" | "select" | "checkbox" | "time";
  labelZh: string;
  labelEn: string;
  placeholderZh?: string;
  placeholderEn?: string;
  hintZh?: string;
  hintEn?: string;
  required?: boolean;
  defaultValue: string | boolean;
  options?: readonly { value: string; labelZh: string; labelEn: string }[];
}

export interface OctoAppCompileInput {
  values: Record<string, string | boolean>;
  connector: OctoAppConnectorInfo | null;
  deliveryChannelId: string | null;
  deliveryChatId: string | null;
  workspaceRoot: string | null;
  timezone: string;
  zh: boolean;
}

export interface OctoAppRecipe {
  id: string;
  category: Exclude<OctoAppCategory, "all">;
  icon: OctoAppIconKind;
  accent: OctoAppAccent;
  nameZh: string;
  nameEn: string;
  taglineZh: string;
  taglineEn: string;
  badgeZh: string;
  badgeEn: string;
  /** Optional MCP dependency auto-checked against live connectors. */
  mcpRequirement?: OctoAppMcpRequirement;
  /** Whether selecting an IM channel is required as the trigger source. */
  requiresImSource?: boolean;
  /** True when enabling produces a one-time copyable Webhook URL. */
  isWebhook?: boolean;
  fields: readonly OctoAppField[];
  /** Human-readable validation error when values are invalid, or null. */
  validate?: (values: Record<string, string | boolean>, zh: boolean) => string | null;
  compile: (input: OctoAppCompileInput) => GoalDraft;
  /** Match existing Goals belonging to this app so the gallery shows live running counts. */
  matchesGoal: (goal: Goal) => boolean;
}

export interface ResolvedMcpDependency {
  requirement: OctoAppMcpRequirement;
  connector: OctoAppConnectorInfo | null;
  connected: boolean;
}

export function resolveMcpDependency(
  app: OctoAppRecipe,
  connectors: readonly OctoAppConnectorInfo[],
): ResolvedMcpDependency | null {
  const req = app.mcpRequirement;
  if (!req) return null;
  const matched =
    connectors.find(
      (c) =>
        c.enabled !== false &&
        req.match.test(`${c.id} ${c.name}`),
    ) ??
    connectors.find((c) => req.match.test(`${c.id} ${c.name}`)) ??
    null;
  const connected = Boolean(
    matched &&
      matched.enabled !== false &&
      (matched.status === undefined || matched.status === "connected"),
  );
  return { requirement: req, connector: matched, connected };
}

export function defaultValuesForApp(
  app: OctoAppRecipe,
  zh: boolean,
): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const field of app.fields) {
    if (typeof field.defaultValue === "string" && field.key === "keywords") {
      out[field.key] = zh ? "紧急, 故障, 报警" : "urgent, outage, alert";
    } else if (typeof field.defaultValue === "string" && field.key === "topics") {
      out[field.key] = zh
        ? "股市、军事、政治、科技"
        : "Markets, Geopolitics, Policy, Tech";
    } else if (typeof field.defaultValue === "string" && field.key === "focus") {
      out[field.key] = zh
        ? "AI 大模型发布、开源突破、算力芯片与投融资"
        : "Frontier AI model releases, open-source milestones, chips & deals";
    } else {
      out[field.key] = field.defaultValue;
    }
  }
  return out;
}

export function parseGitHubRepoSlug(
  raw: string,
): { owner: string; repo: string } | null {
  const trimmed = raw
    .trim()
    .replace(/^https?:\/\/(?:www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");
  const parts = trimmed.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0]!.trim();
  const repo = parts[1]!.trim();
  if (!/^[A-Za-z0-9._-]+$/.test(owner) || !/^[A-Za-z0-9._-]+$/.test(repo)) {
    return null;
  }
  return { owner, repo };
}

function splitTime(raw: string): { hour: number; minute: number } {
  const [hRaw = "9", mRaw = "0"] = raw.split(":");
  const hour = Math.min(23, Math.max(0, Number.parseInt(hRaw, 10) || 0));
  const minute = Math.min(59, Math.max(0, Number.parseInt(mRaw, 10) || 0));
  return { hour, minute };
}

export const OCTO_APPS: readonly OctoAppRecipe[] = [
  {
    id: "github-pr-sentinel",
    category: "dev",
    icon: "github-pr",
    accent: "purple",
    nameZh: "GitHub PR 哨兵",
    nameEn: "GitHub PR Sentinel",
    taglineZh: "仓库出现新 PR 自动读 diff，200 字中文评审摘要直发手机。",
    taglineEn:
      "Auto-reviews newly opened PRs and sends a concise risk & diff summary to your chat.",
    badgeZh: "事件驱动 · 0 空闲 Token",
    badgeEn: "Event-driven · 0 idle tokens",
    mcpRequirement: {
      match: /github/i,
      labelZh: "GitHub MCP",
      labelEn: "GitHub MCP",
      fallbackConnectorId: "github-mcp",
      required: true,
    },
    fields: [
      {
        key: "repo",
        kind: "text",
        labelZh: "监控仓库（owner/repo 或 GitHub 链接）",
        labelEn: "Repository (owner/repo or URL)",
        placeholderZh: "例如：octos-org/octospace",
        placeholderEn: "e.g. octos-org/octospace",
        required: true,
        defaultValue: "octos-org/octospace",
      },
      {
        key: "pollMins",
        kind: "select",
        labelZh: "零成本巡检频率",
        labelEn: "Zero-LLM poll frequency",
        defaultValue: "5",
        options: [
          { value: "1", labelZh: "每 1 分钟（实时测试推荐）", labelEn: "Every 1 min (fast test)" },
          { value: "5", labelZh: "每 5 分钟（推荐）", labelEn: "Every 5 min (recommended)" },
          { value: "15", labelZh: "每 15 分钟", labelEn: "Every 15 min" },
        ],
      },
      {
        key: "ignoreDraft",
        kind: "checkbox",
        labelZh: "忽略 Draft 草稿 PR（不打扰）",
        labelEn: "Ignore draft PRs quietly",
        defaultValue: true,
      },
    ],
    validate(values, zh) {
      const slug = parseGitHubRepoSlug(String(values.repo ?? ""));
      if (!slug) {
        return zh
          ? "请填写合法的仓库名，格式为 owner/repo（例如 octos-org/octospace）。"
          : "Enter a valid repository in owner/repo format (e.g. octos-org/octospace).";
      }
      return null;
    },
    compile({
      values,
      connector,
      deliveryChannelId,
      deliveryChatId,
      workspaceRoot,
      zh,
    }) {
      const slug = parseGitHubRepoSlug(String(values.repo ?? ""))!;
      const pollMins = Math.max(1, Number.parseInt(String(values.pollMins ?? "5"), 10) || 5);
      const ignoreDraft = values.ignoreDraft !== false;
      const trigger: GoalTrigger = {
        kind: "mcp_poll",
        connector_id: connector?.id ?? "github-mcp",
        tool_name: "list_pull_requests",
        arguments: {
          owner: slug.owner,
          repo: slug.repo,
          state: "open",
          sort: "created",
          direction: "desc",
          perPage: 10,
          fields: [
            "number",
            "title",
            "state",
            "draft",
            "html_url",
            "user",
            "created_at",
            "updated_at",
            "head",
            "base",
          ],
        },
      };
      return {
        title: zh
          ? `GitHub PR 哨兵 · ${slug.owner}/${slug.repo}`
          : `GitHub PR Sentinel · ${slug.owner}/${slug.repo}`,
        prompt: zh
          ? `收到仓库 ${slug.owner}/${slug.repo} 的新 PR 事件。${ignoreDraft ? "如果事件里所有新 PR 都是 draft 草稿状态，直接仅回复 GOAL_NO_NOTIFY 静默跳过。" : ""}请使用 github-mcp 查看该 PR 的改动文件与核心 diff，输出 200 字以内中文评审摘要，包含：PR 标题与编号、作者、核心改动、潜在风险/建议，以及可点击 PR 链接。`
          : `A new pull request appeared in ${slug.owner}/${slug.repo}. ${ignoreDraft ? "If all newly detected PRs are drafts, reply GOAL_NO_NOTIFY to stay silent. " : ""}Inspect changed files via github-mcp and write a concise review brief (<180 words) covering title/number, author, key changes, risks, and direct PR link.`,
        ...(workspaceRoot ? { workspaceRoot } : {}),
        maxTurns: 365,
        intervalSecs: pollMins * 60,
        trigger,
        ...(deliveryChannelId ? { deliveryChannelId } : {}),
        ...(deliveryChatId ? { deliveryChatId } : {}),
      };
    },
    matchesGoal(goal) {
      return (
        goal.trigger?.kind === "mcp_poll" &&
        goal.trigger.tool_name === "list_pull_requests"
      );
    },
  },
  {
    id: "calendar-pre-brief",
    category: "workspace",
    icon: "calendar",
    accent: "blue",
    nameZh: "会前 15 分钟简报",
    nameEn: "Pre-Meeting Brief",
    taglineZh: "开会前自动翻阅参会人历史邮件与文档，推送 1 分钟会前速览。",
    taglineEn:
      "Pulls attendee context from Gmail & Drive before each meeting and delivers a 1-min brief.",
    badgeZh: "0 配置 · 自动巡检",
    badgeEn: "Zero-config · Auto-watch",
    mcpRequirement: {
      match: /calendar/i,
      labelZh: "Google Calendar MCP",
      labelEn: "Google Calendar MCP",
      fallbackConnectorId: "google-calendar-mcp",
      required: true,
    },
    fields: [
      {
        key: "leadMins",
        kind: "select",
        labelZh: "提前多久提醒",
        labelEn: "Lead time before meeting",
        defaultValue: "15",
        options: [
          { value: "10", labelZh: "会前 10 分钟", labelEn: "10 minutes before" },
          { value: "15", labelZh: "会前 15 分钟（推荐）", labelEn: "15 minutes before (recommended)" },
          { value: "30", labelZh: "会前 30 分钟", labelEn: "30 minutes before" },
        ],
      },
    ],
    compile({
      values,
      connector,
      deliveryChannelId,
      deliveryChatId,
      workspaceRoot,
      zh,
    }) {
      const leadMins = Math.max(5, Number.parseInt(String(values.leadMins ?? "15"), 10) || 15);
      const trigger: GoalTrigger = {
        kind: "calendar_upcoming",
        connector_id: connector?.id ?? "google-calendar-mcp",
        lead_mins: leadMins,
      };
      return {
        title: zh
          ? `会前 ${leadMins} 分钟简报`
          : `Pre-Meeting Brief (-${leadMins}m)`,
        prompt: zh
          ? "针对即将开始的会议，结合 Google Calendar 议程（以及可用的 Gmail / Google Drive 相关往来记录）整理一份 1 分钟中文会前简报：会议主题与时间、参会人背景、上次相关沟通结论、建议本次确认的 3 个要点。如果是纯个人占位或无需准备的提醒，直接回复 GOAL_NO_NOTIFY 静默跳过。"
          : "For the upcoming meeting, combine calendar details with relevant Gmail/Drive context to deliver a 1-minute briefing: topic & time, attendee context, prior threads, and 3 agenda items. Reply GOAL_NO_NOTIFY for personal blocks or empty holds.",
        ...(workspaceRoot ? { workspaceRoot } : {}),
        maxTurns: 365,
        intervalSecs: 180,
        trigger,
        ...(deliveryChannelId ? { deliveryChannelId } : {}),
        ...(deliveryChatId ? { deliveryChatId } : {}),
      };
    },
    matchesGoal(goal) {
      return goal.trigger?.kind === "calendar_upcoming";
    },
  },
  {
    id: "gmail-vip-radar",
    category: "workspace",
    icon: "mail",
    accent: "orange",
    nameZh: "VIP 重要邮件雷达",
    nameEn: "VIP Email Radar",
    taglineZh: "自动屏蔽广告与噪音，重要来信附中文摘要与回复草稿直推手机。",
    taglineEn:
      "Filters out promos & noise; summarizes urgent emails with ready-to-send reply drafts.",
    badgeZh: "事件驱动 · 静默降噪",
    badgeEn: "Event-driven · Noise-filtered",
    mcpRequirement: {
      match: /gmail|mail/i,
      labelZh: "Gmail MCP",
      labelEn: "Gmail MCP",
      fallbackConnectorId: "google-gmail-mcp",
      required: true,
    },
    fields: [
      {
        key: "vipFilter",
        kind: "text",
        labelZh: "VIP 发件人或关键词（可选）",
        labelEn: "VIP senders or keywords (optional)",
        placeholderZh: "留空自动识别重要邮件；或填如：报价, 合同, boss@company.com",
        placeholderEn: "Leave blank for smart triage, or enter e.g. invoice, urgent",
        defaultValue: "",
      },
      {
        key: "pollMins",
        kind: "select",
        labelZh: "巡检间隔",
        labelEn: "Poll interval",
        defaultValue: "5",
        options: [
          { value: "3", labelZh: "每 3 分钟", labelEn: "Every 3 min" },
          { value: "5", labelZh: "每 5 分钟（推荐）", labelEn: "Every 5 min (recommended)" },
          { value: "15", labelZh: "每 15 分钟", labelEn: "Every 15 min" },
        ],
      },
    ],
    compile({
      values,
      connector,
      deliveryChannelId,
      deliveryChatId,
      workspaceRoot,
      zh,
    }) {
      const vipFilter = String(values.vipFilter ?? "").trim();
      const pollMins = Math.max(1, Number.parseInt(String(values.pollMins ?? "5"), 10) || 5);
      const hasSearchThreads = Boolean(
        connector?.tools.some((t) => t === "search_threads"),
      );
      const listTool = hasSearchThreads
        ? "search_threads"
        : (connector?.tools.find((t) =>
            /^(?:search_threads|list_messages|search_messages)$/i.test(t),
          ) ?? "search_threads");
      const queryText = "is:unread -category:promotions -category:social";
      const argumentsObj: Record<string, unknown> =
        listTool === "search_threads"
          ? {
              query: queryText,
              pageSize: 15,
              view: "THREAD_VIEW_MINIMAL",
            }
          : { q: queryText };
      const trigger: GoalTrigger = {
        kind: "mcp_poll",
        connector_id: connector?.id ?? "google-gmail-mcp",
        tool_name: listTool,
        arguments: argumentsObj,
        ...(vipFilter ? { match_contains: vipFilter } : {}),
      };
      return {
        title: vipFilter
          ? zh
            ? `VIP 邮件雷达 · ${vipFilter.slice(0, 18)}`
            : `VIP Email Radar · ${vipFilter.slice(0, 18)}`
          : zh
            ? "VIP 重要邮件雷达"
            : "VIP Email Radar",
        prompt: zh
          ? `阅读本次新收到的未读邮件详情${vipFilter ? `（重点关注：${vipFilter}）` : ""}。仅当邮件涉及重要人物、明确行动项、紧急审批、报价/客户沟通或异常告警时，整理精炼中文摘要并附 1 段可直接发送的回复草稿；普通订阅通讯、营销广告或自动通知请直接回复 GOAL_NO_NOTIFY 静默跳过。`
          : `Read the newly arrived unread emails${vipFilter ? ` (focus: ${vipFilter})` : ""}. Summarize only urgent, high-signal, or actionable messages with a concise reply draft; reply GOAL_NO_NOTIFY for newsletters, promotions, or automated noise.`,
        ...(workspaceRoot ? { workspaceRoot } : {}),
        maxTurns: 365,
        intervalSecs: pollMins * 60,
        trigger,
        ...(deliveryChannelId ? { deliveryChannelId } : {}),
        ...(deliveryChatId ? { deliveryChatId } : {}),
      };
    },
    matchesGoal(goal) {
      return (
        goal.trigger?.kind === "mcp_poll" &&
        /gmail|mail/i.test(goal.trigger.connector_id)
      );
    },
  },
  {
    id: "github-ci-medic",
    category: "dev",
    icon: "webhook",
    accent: "green",
    nameZh: "GitHub Webhook 实时响应",
    nameEn: "GitHub Webhook Responder",
    taglineZh: "毫秒级接收 GitHub PR / CI 失败回调，HMAC 验签后自动分析推送。",
    taglineEn:
      "Receives signed GitHub PR & CI failure webhooks in real time and diagnoses issues.",
    badgeZh: "Webhook 毫秒级 · HMAC 验签",
    badgeEn: "Instant Webhook · HMAC verified",
    isWebhook: true,
    fields: [
      {
        key: "eventType",
        kind: "select",
        labelZh: "监听哪类 GitHub 事件",
        labelEn: "GitHub event filter",
        defaultValue: "pull_request.opened",
        options: [
          {
            value: "pull_request.opened",
            labelZh: "新开 PR（pull_request.opened）",
            labelEn: "New PR opened (pull_request.opened)",
          },
          {
            value: "workflow_run.failure",
            labelZh: "CI 构建失败（workflow_run.failure）",
            labelEn: "CI failure (workflow_run.failure)",
          },
          {
            value: "pull_request.opened,workflow_run.failure",
            labelZh: "新开 PR + CI 失败同时监听",
            labelEn: "Both new PR & CI failure",
          },
        ],
      },
    ],
    compile({ values, deliveryChannelId, deliveryChatId, workspaceRoot, zh }) {
      const rawFilter = String(values.eventType ?? "pull_request.opened");
      const eventFilter = rawFilter
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const trigger: GoalTrigger = {
        kind: "webhook",
        provider: "github",
        event_filter: eventFilter,
      };
      return {
        title: zh
          ? "GitHub Webhook 实时响应"
          : "GitHub Webhook Responder",
        prompt: zh
          ? "解析收到的 GitHub Webhook 事件载荷：若是新开 PR，用简洁中文总结标题、作者、核心改动与建议关注点；若是 CI 构建失败，提炼失败工作流、分支、提交与排查建议（如已连接 github-mcp 可进一步拉取详情）。若是无关或机器人噪音事件，直接回复 GOAL_NO_NOTIFY 静默跳过。"
          : "Analyze the incoming GitHub webhook payload: for new PRs summarize title, author, changes, and review focus; for CI failures extract workflow, branch, commit, and likely root cause (inspect details via github-mcp if available). Reply GOAL_NO_NOTIFY for noise.",
        ...(workspaceRoot ? { workspaceRoot } : {}),
        maxTurns: 365,
        trigger,
        ...(deliveryChannelId ? { deliveryChannelId } : {}),
        ...(deliveryChatId ? { deliveryChatId } : {}),
      };
    },
    matchesGoal(goal) {
      return goal.trigger?.kind === "webhook";
    },
  },
  {
    id: "im-urgent-sentinel",
    category: "im",
    icon: "im",
    accent: "blue",
    nameZh: "群聊紧急哨兵",
    nameEn: "IM Urgent Sentinel",
    taglineZh: "实时守望飞书 / Telegram 群消息，命中关键词或 @ 立刻排查汇报。",
    taglineEn:
      "Watches Feishu / Telegram chats for @mentions or urgent keywords and triages immediately.",
    badgeZh: "实时监听 · 毫秒触发",
    badgeEn: "Push watcher · Instant",
    requiresImSource: true,
    fields: [
      {
        key: "keywords",
        kind: "text",
        labelZh: "触发关键词（逗号分隔）",
        labelEn: "Trigger keywords (comma-separated)",
        placeholderZh: "例如：紧急, 线上故障, 报警, 客户投诉",
        placeholderEn: "e.g. urgent, outage, alert, incident",
        defaultValue: "紧急, 故障, 报警",
      },
      {
        key: "onMention",
        kind: "checkbox",
        labelZh: "群里有人 @ 机器人时自动触发",
        labelEn: "Trigger whenever the bot is @mentioned",
        defaultValue: true,
      },
    ],
    compile({ values, deliveryChannelId, deliveryChatId, workspaceRoot, zh }) {
      const keywords = String(values.keywords ?? "")
        .split(/[,，\n]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const onMention = values.onMention !== false;
      const trigger: GoalTrigger = {
        kind: "im_event",
        channel_id: deliveryChannelId ?? "",
        on_mention: onMention,
        keywords,
      };
      return {
        title: zh
          ? `群聊紧急哨兵${keywords.length ? ` · ${keywords.slice(0, 2).join("/")}` : ""}`
          : `IM Urgent Sentinel${keywords.length ? ` · ${keywords.slice(0, 2).join("/")}` : ""}`,
        prompt: zh
          ? "针对触发本次哨兵的群聊消息，先核实相关上下文（必要时检索工作区或已接入的插件），整理事件要点、影响判断与建议下一步行动并简洁汇报。如果只是闲聊误触发，直接回复 GOAL_NO_NOTIFY 静默跳过。"
          : "Analyze the triggering IM message, gather relevant context from workspace or connected tools, and report key facts plus recommended next steps. Reply GOAL_NO_NOTIFY on casual false positives.",
        ...(workspaceRoot ? { workspaceRoot } : {}),
        maxTurns: 365,
        trigger,
        ...(deliveryChannelId ? { deliveryChannelId } : {}),
        ...(deliveryChatId ? { deliveryChatId } : {}),
      };
    },
    matchesGoal(goal) {
      return goal.trigger?.kind === "im_event";
    },
  },
  {
    id: "daily-news-brief",
    category: "briefing",
    icon: "news",
    accent: "orange",
    nameZh: "每日要闻简报",
    nameEn: "Daily News Briefing",
    taglineZh: "按本地作息自动联网聚合权威新闻，附可点击来源链接直推手机。",
    taglineEn:
      "Daily local-timezone news digest with verified source links delivered to your chat.",
    badgeZh: "每日定时 · 本地时区",
    badgeEn: "Daily · Local timezone",
    fields: [
      {
        key: "time",
        kind: "time",
        labelZh: "每天推送时间",
        labelEn: "Daily delivery time",
        defaultValue: "09:00",
      },
      {
        key: "topics",
        kind: "text",
        labelZh: "重点关注板块",
        labelEn: "Focus topics",
        defaultValue: "股市、军事、政治、科技",
      },
    ],
    compile({
      values,
      deliveryChannelId,
      deliveryChatId,
      workspaceRoot,
      timezone,
      zh,
    }) {
      const { hour, minute } = splitTime(String(values.time ?? "09:00"));
      const topics = String(values.topics ?? "").trim() || (zh ? "股市、军事、政治、科技" : "Markets, Geopolitics, Policy, Tech");
      return {
        title: zh
          ? `每日要闻简报（${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}）`
          : `Daily News Briefing (${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")})`,
        prompt: zh
          ? `检索过去 24 小时权威新闻来源，整理一份 800–1200 字中文「今日要闻」日报，重点覆盖：${topics}。每个板块 3–5 条并附真实可点击链接与关键数字，结尾用一句话总结。直接输出日报正文。`
          : `Search authoritative news from the last 24 hours and deliver a concise daily briefing covering: ${topics} (3–5 items per section with key numbers and verified Markdown links), ending with a one-line takeaway.`,
        ...(workspaceRoot ? { workspaceRoot } : {}),
        maxTurns: 365,
        cronExpr: `${minute} ${hour} * * *`,
        timezone: timezone || detectBrowserTimezone(),
        ...(deliveryChannelId ? { deliveryChannelId } : {}),
        ...(deliveryChatId ? { deliveryChatId } : {}),
      };
    },
    matchesGoal(goal) {
      return (
        !goal.trigger &&
        Boolean(goal.cronExpr) &&
        /要闻|news\s*brief/i.test(goal.title)
      );
    },
  },
  {
    id: "market-close-tracker",
    category: "briefing",
    icon: "trend",
    accent: "green",
    nameZh: "美股收盘追踪",
    nameEn: "US Market Close Tracker",
    taglineZh: "工作日收盘自动汇总三大指数、重点标的异动与财报评级变化。",
    taglineEn:
      "Weekday market close recap covering major indices, watchlist moves, and earnings.",
    badgeZh: "工作日定时 · 本地时区",
    badgeEn: "Weekdays · Local timezone",
    fields: [
      {
        key: "time",
        kind: "time",
        labelZh: "工作日推送时间",
        labelEn: "Weekday delivery time",
        defaultValue: "16:30",
      },
      {
        key: "watchlist",
        kind: "text",
        labelZh: "重点关注标的",
        labelEn: "Watchlist tickers",
        defaultValue: "NVDA, AAPL, MSFT, GOOGL, AMZN, META, TSLA",
      },
    ],
    compile({
      values,
      deliveryChannelId,
      deliveryChatId,
      workspaceRoot,
      timezone,
      zh,
    }) {
      const { hour, minute } = splitTime(String(values.time ?? "16:30"));
      const watchlist =
        String(values.watchlist ?? "").trim() ||
        "NVDA, AAPL, MSFT, GOOGL, AMZN, META, TSLA";
      return {
        title: zh ? "美股收盘追踪" : "US Market Close Tracker",
        prompt: zh
          ? `检索今日美股收盘行情：汇总标普 500、纳指、道指收盘点位与涨跌幅、核心驱动因素，重点追踪 ${watchlist} 的异动、财报与大行评级变化，以及美债收益率、原油与黄金变动。全部引用真实数据与链接。`
          : `Summarize today's US market close: S&P 500, Nasdaq, and Dow levels & % changes, key drivers, moves across ${watchlist}, notable earnings/ratings, plus Treasury yields, oil, and gold with verified links.`,
        ...(workspaceRoot ? { workspaceRoot } : {}),
        maxTurns: 365,
        cronExpr: `${minute} ${hour} * * 1-5`,
        timezone: timezone || detectBrowserTimezone(),
        ...(deliveryChannelId ? { deliveryChannelId } : {}),
        ...(deliveryChatId ? { deliveryChatId } : {}),
      };
    },
    matchesGoal(goal) {
      return (
        !goal.trigger &&
        Boolean(goal.cronExpr) &&
        /美股收盘|market\s*close/i.test(goal.title)
      );
    },
  },
  {
    id: "weekly-ai-pdf",
    category: "briefing",
    icon: "doc",
    accent: "purple",
    nameZh: "AI 周报 PDF 出版商",
    nameEn: "Weekly AI PDF Publisher",
    taglineZh: "每周自动深度调研行业动态，排版成 PDF 附件直发手机与工作区。",
    taglineEn:
      "Weekly research roundup typeset into a clean PDF delivered straight to IM & workspace.",
    badgeZh: "每周定时 · PDF 附件直发",
    badgeEn: "Weekly · PDF attachment",
    fields: [
      {
        key: "time",
        kind: "time",
        labelZh: "每周一推送时间",
        labelEn: "Monday delivery time",
        defaultValue: "09:00",
      },
      {
        key: "focus",
        kind: "text",
        labelZh: "周报专题方向",
        labelEn: "Report focus",
        defaultValue: "AI 大模型发布、开源突破、算力芯片与投融资",
      },
    ],
    compile({
      values,
      deliveryChannelId,
      deliveryChatId,
      workspaceRoot,
      timezone,
      zh,
    }) {
      const { hour, minute } = splitTime(String(values.time ?? "09:00"));
      const focus =
        String(values.focus ?? "").trim() ||
        (zh ? "AI 大模型发布、开源突破、算力芯片与投融资" : "Frontier AI models, open source, chips & deals");
      return {
        title: zh ? "AI 周报 PDF 出版商" : "Weekly AI PDF Publisher",
        prompt: zh
          ? `检索过去 7 天以下领域的重点进展：${focus}。先输出精炼中文周报摘要，同时生成一份排版美观的 PDF 周报保存在工作区并作为附件随消息推送。`
          : `Research the last 7 days across: ${focus}. Deliver an executive summary and export a cleanly typeset PDF report to the workspace and as a chat attachment.`,
        ...(workspaceRoot ? { workspaceRoot } : {}),
        maxTurns: 365,
        cronExpr: `${minute} ${hour} * * 1`,
        timezone: timezone || detectBrowserTimezone(),
        ...(deliveryChannelId ? { deliveryChannelId } : {}),
        ...(deliveryChatId ? { deliveryChatId } : {}),
      };
    },
    matchesGoal(goal) {
      return (
        !goal.trigger &&
        Boolean(goal.cronExpr) &&
        /周报|weekly\s*ai\s*pdf/i.test(goal.title)
      );
    },
  },
];

export function preferredOnlineChannel(
  channels: readonly ImChannelView[],
): ImChannelView | null {
  return (
    channels.find((ch) => {
      if (!ch.enabled) return false;
      const st = (ch.stats.connection_state ?? "").toLowerCase();
      return (
        ch.stats.polling_active ||
        st === "connected" ||
        st === "polling" ||
        st === "online" ||
        st === "ready"
      );
    }) ??
    channels.find((ch) => ch.enabled) ??
    null
  );
}
