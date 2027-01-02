import type { Goal, GoalTrigger } from "@octos-org/octospace-client/goals";
import type { ImChannelView } from "@octos-org/octospace-client/im-channels";

export type TaskKind = "recurring" | "trigger" | "until-done";
export type RecurringFrequency =
  "daily" | "weekdays" | "weekly" | "interval" | "cron";

export interface TimezoneOption {
  id: string;
  labelZh: string;
  labelEn: string;
}

export const COMMON_TIMEZONES: readonly TimezoneOption[] = [
  {
    id: "America/Los_Angeles",
    labelZh: "America/Los_Angeles (美西时间)",
    labelEn: "America/Los_Angeles (Pacific)",
  },
  {
    id: "America/New_York",
    labelZh: "America/New_York (美东时间)",
    labelEn: "America/New_York (Eastern)",
  },
  {
    id: "Asia/Shanghai",
    labelZh: "Asia/Shanghai (北京时间)",
    labelEn: "Asia/Shanghai (China)",
  },
  {
    id: "Asia/Tokyo",
    labelZh: "Asia/Tokyo (东京时间)",
    labelEn: "Asia/Tokyo (Japan)",
  },
  {
    id: "Asia/Singapore",
    labelZh: "Asia/Singapore (新加坡)",
    labelEn: "Asia/Singapore (SGT)",
  },
  {
    id: "Europe/London",
    labelZh: "Europe/London (伦敦时间)",
    labelEn: "Europe/London (UK)",
  },
  {
    id: "Europe/Berlin",
    labelZh: "Europe/Berlin (中欧时间)",
    labelEn: "Europe/Berlin (CET)",
  },
  { id: "UTC", labelZh: "UTC (协调世界时)", labelEn: "UTC" },
];

export function detectBrowserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz.trim()) return tz;
  } catch {
    // ignore
  }
  return "America/Los_Angeles";
}

export function timezoneOptionsFor(currentTz: string): TimezoneOption[] {
  const browserTz = detectBrowserTimezone();
  const base = [...COMMON_TIMEZONES];
  for (const extra of [browserTz, currentTz]) {
    if (extra && !base.some((item) => item.id === extra)) {
      base.unshift({ id: extra, labelZh: extra, labelEn: extra });
    }
  }
  return base;
}

export function shortTzLabel(tz: string | null, date = new Date()): string {
  const zone = tz || "UTC";
  if (zone === "UTC") return "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      timeZoneName: "short",
    }).formatToParts(date);
    const name = parts.find((p) => p.type === "timeZoneName")?.value;
    if (name) return name;
  } catch {
    // fallback
  }
  return zone.split("/").pop()?.replaceAll("_", " ") ?? zone;
}

export interface ParsedCronForm {
  frequency: "daily" | "weekdays" | "weekly" | "cron";
  time: string; // HH:MM
  weekdays: number[]; // 0=Sun..6=Sat
}

export function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0");
}

export function parseCronToForm(expr: string): ParsedCronForm {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    return { frequency: "cron", time: "09:00", weekdays: [1, 3, 5] };
  }
  const [minS, hourS, dom, month, dow] = parts as [
    string,
    string,
    string,
    string,
    string,
  ];
  const min = /^\d+$/.test(minS) ? Number(minS) : NaN;
  const hour = /^\d+$/.test(hourS) ? Number(hourS) : NaN;
  if (
    !Number.isInteger(min) ||
    !Number.isInteger(hour) ||
    min < 0 ||
    min > 59 ||
    hour < 0 ||
    hour > 23 ||
    dom !== "*" ||
    month !== "*"
  ) {
    return { frequency: "cron", time: "09:00", weekdays: [1, 3, 5] };
  }
  const time = `${pad2(hour)}:${pad2(min)}`;
  if (dow === "*") {
    return { frequency: "daily", time, weekdays: [1, 2, 3, 4, 5] };
  }
  if (dow === "1-5" || dow === "1,2,3,4,5") {
    return { frequency: "weekdays", time, weekdays: [1, 2, 3, 4, 5] };
  }
  if (/^[0-7](,[0-7])*$/.test(dow)) {
    const days = Array.from(
      new Set(dow.split(",").map((d) => (Number(d) === 7 ? 0 : Number(d)))),
    ).sort((a, b) => a - b);
    if (days.length > 0 && days.length < 7) {
      return { frequency: "weekly", time, weekdays: days };
    }
  }
  return { frequency: "cron", time, weekdays: [1, 3, 5] };
}

export function buildCronFromForm(
  frequency: "daily" | "weekdays" | "weekly" | "cron",
  time: string,
  weekdays: number[],
  customCron: string,
): string {
  if (frequency === "cron") return customCron.trim();
  const [hRaw = "9", mRaw = "0"] = time.split(":");
  const h = Math.min(23, Math.max(0, Number.parseInt(hRaw, 10) || 0));
  const m = Math.min(59, Math.max(0, Number.parseInt(mRaw, 10) || 0));
  if (frequency === "daily") return `${m} ${h} * * *`;
  if (frequency === "weekdays") return `${m} ${h} * * 1-5`;
  const normalized = Array.from(
    new Set(weekdays.filter((d) => d >= 0 && d <= 6)),
  ).sort((a, b) => a - b);
  const dow = normalized.length > 0 ? normalized.join(",") : "1";
  return `${m} ${h} * * ${dow}`;
}

export function validateFiveFieldCron(expr: string): string | null {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    return "Cron must have 5 fields (min hour dom month dow)";
  }
  const bounds: readonly [number, number][] = [
    [0, 59],
    [0, 23],
    [1, 31],
    [1, 12],
    [0, 7],
  ];
  for (let i = 0; i < 5; i += 1) {
    const part = parts[i]!;
    const [min, max] = bounds[i]!;
    for (const token of part.split(",")) {
      if (!token) return "Empty item in cron field";
      const [base, stepRaw] = token.split("/");
      if (stepRaw !== undefined) {
        if (!/^\d+$/.test(stepRaw) || Number(stepRaw) < 1) {
          return `Invalid cron step /${stepRaw}`;
        }
      }
      if (base === "*") continue;
      if (base && base.includes("-")) {
        const [aS, bS] = base.split("-");
        if (!aS || !bS || !/^\d+$/.test(aS) || !/^\d+$/.test(bS)) {
          return `Invalid cron range ${base}`;
        }
        const a = Number(aS);
        const b = Number(bS);
        if (a < min || b > max || a > b)
          return `Cron range ${base} out of bounds`;
      } else if (base && /^\d+$/.test(base)) {
        const v = Number(base);
        if (v < min || v > max) return `Cron value ${v} out of bounds`;
      } else {
        return `Invalid cron value ${token}`;
      }
    }
  }
  return null;
}

function parseCronFieldMask(
  part: string,
  min: number,
  max: number,
  isDow: boolean,
): Set<number> {
  const out = new Set<number>();
  for (const token of part.split(",")) {
    const [base = "*", stepRaw] = token.split("/");
    const step = stepRaw ? Math.max(1, Number(stepRaw)) : 1;
    let start = min;
    let end = max;
    if (base === "*") {
      start = min;
      end = max;
    } else if (base.includes("-")) {
      const [aS, bS] = base.split("-");
      start = Number(aS);
      end = Number(bS);
    } else {
      start = Number(base);
      end = stepRaw ? max : start;
    }
    for (let v = start; v <= end; v += step) {
      out.add(isDow && v === 7 ? 0 : v);
    }
  }
  return out;
}

interface LocalDateParts {
  minute: number;
  hour: number;
  day: number;
  month: number;
  weekday: number;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function zonedParts(date: Date, timeZone: string): LocalDateParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(date);
  let minute = 0;
  let hour = 0;
  let day = 1;
  let month = 1;
  let weekday = 0;
  for (const p of parts) {
    if (p.type === "minute") minute = Number(p.value);
    else if (p.type === "hour") hour = Number(p.value) % 24;
    else if (p.type === "day") day = Number(p.value);
    else if (p.type === "month") month = Number(p.value);
    else if (p.type === "weekday") weekday = WEEKDAY_MAP[p.value] ?? 0;
  }
  return { minute, hour, day, month, weekday };
}

/**
 * Compute up to `count` upcoming trigger timestamps in the goal's IANA timezone
 * (native browser Intl DST rules).
 */
export function computeNextCronRuns(
  expr: string,
  timezone: string | null,
  count = 3,
  fromDate = new Date(),
): Date[] {
  if (validateFiveFieldCron(expr)) return [];
  const zone = timezone || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
  } catch {
    return [];
  }
  const [mS, hS, dS, moS, wS] = expr.trim().split(/\s+/) as [
    string,
    string,
    string,
    string,
    string,
  ];
  const mins = parseCronFieldMask(mS, 0, 59, false);
  const hours = parseCronFieldMask(hS, 0, 23, false);
  const doms = parseCronFieldMask(dS, 1, 31, false);
  const months = parseCronFieldMask(moS, 1, 12, false);
  const dows = parseCronFieldMask(wS, 0, 7, true);

  const results: Date[] = [];
  // Start at the next whole minute
  let cursorMs = Math.floor(fromDate.getTime() / 60_000) * 60_000 + 60_000;
  const maxSteps = 60 * 24 * 32; // up to 32 days lookahead
  for (let step = 0; step < maxSteps && results.length < count; step += 1) {
    const dt = new Date(cursorMs);
    const p = zonedParts(dt, zone);
    if (!months.has(p.month) || !doms.has(p.day) || !dows.has(p.weekday)) {
      // Jump ahead by remaining hours of this local day (min 15 min safety step near DST)
      const minsLeft = Math.max(15, (23 - p.hour) * 60 + (59 - p.minute));
      cursorMs += minsLeft * 60_000;
      continue;
    }
    if (!hours.has(p.hour)) {
      const minsLeft = Math.max(1, 60 - p.minute);
      cursorMs += minsLeft * 60_000;
      continue;
    }
    if (mins.has(p.minute)) {
      results.push(dt);
    }
    cursorMs += 60_000;
  }
  return results;
}

export function computeGoalNextRun(goal: Goal, now = new Date()): Date | null {
  if (goal.status !== "active" || goal.turnsRun >= goal.maxTurns) return null;
  if (goal.trigger) {
    if (goal.trigger.kind === "im_event" || goal.trigger.kind === "webhook") {
      return null;
    }
    if (goal.trigger.kind === "run_at") {
      return goal.trigger.at_ms > now.getTime()
        ? new Date(goal.trigger.at_ms)
        : null;
    }
    const pollSecs =
      goal.intervalSecs ??
      (goal.trigger.kind === "calendar_upcoming" ? 180 : 300);
    const baseMs = goal.lastCheckedAt
      ? Date.parse(goal.lastCheckedAt)
      : goal.lastRunAt
        ? Date.parse(goal.lastRunAt)
        : Date.parse(goal.updatedAt) || now.getTime();
    return new Date(Math.max(now.getTime() + 5_000, baseMs + pollSecs * 1000));
  }
  if (goal.cronExpr) {
    return computeNextCronRuns(goal.cronExpr, goal.timezone, 1, now)[0] ?? null;
  }
  if (goal.intervalSecs) {
    const baseMs = goal.lastRunAt
      ? Date.parse(goal.lastRunAt)
      : Date.parse(goal.updatedAt) || now.getTime();
    const nextMs = Math.max(
      now.getTime() + 5_000,
      baseMs + goal.intervalSecs * 1000,
    );
    return new Date(nextMs);
  }
  return null;
}

const WEEKDAY_ZH = ["日", "一", "二", "三", "四", "五", "六"] as const;
const WEEKDAY_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function formatTriggerHuman(
  trigger: GoalTrigger,
  intervalSecs: number | null,
  zh: boolean,
): string {
  const intervalText = (secs: number) => {
    if (secs >= 3600 && secs % 3600 === 0) {
      return zh ? `每 ${secs / 3600}h` : `every ${secs / 3600}h`;
    }
    if (secs >= 60 && secs % 60 === 0) {
      return zh ? `每 ${secs / 60}m` : `every ${secs / 60}m`;
    }
    return zh ? `每 ${secs}s` : `every ${secs}s`;
  };
  switch (trigger.kind) {
    case "calendar_upcoming": {
      const lead = trigger.lead_mins ?? 15;
      return zh
        ? `会前 ${lead} 分钟提醒（${intervalText(intervalSecs ?? 180)}巡检）`
        : `Calendar -${lead}m (${intervalText(intervalSecs ?? 180)})`;
    }
    case "mcp_poll":
      return zh
        ? `MCP 轮询 · ${trigger.tool_name}（${intervalText(intervalSecs ?? 300)}）`
        : `MCP poll · ${trigger.tool_name} (${intervalText(intervalSecs ?? 300)})`;
    case "im_event": {
      const parts: string[] = [];
      if (trigger.on_mention) parts.push(zh ? "@提及" : "@mention");
      if (trigger.keywords?.length) {
        parts.push(trigger.keywords.slice(0, 3).join("/"));
      }
      const filterDesc = parts.length > 0 ? ` · ${parts.join(" / ")}` : "";
      return zh ? `IM 事件监听${filterDesc}` : `IM watcher${filterDesc}`;
    }
    case "webhook": {
      const provider = trigger.provider ? ` · ${trigger.provider}` : "";
      return zh ? `Webhook 回调触发${provider}` : `Webhook trigger${provider}`;
    }
    case "run_at":
      return zh
        ? `一次性定时 · ${formatLocalDateTime(new Date(trigger.at_ms), null, true)}`
        : `One-shot · ${formatLocalDateTime(new Date(trigger.at_ms), null, false)}`;
  }
}

export function formatScheduleHuman(
  cronExpr: string | null,
  intervalSecs: number | null,
  timezone: string | null,
  zh: boolean,
  trigger?: GoalTrigger | null,
): string {
  if (trigger) {
    return formatTriggerHuman(trigger, intervalSecs, zh);
  }
  if (cronExpr) {
    const parsed = parseCronToForm(cronExpr);
    const tzShort = shortTzLabel(timezone);
    if (parsed.frequency === "daily") {
      return zh
        ? `每天 ${parsed.time} (${tzShort})`
        : `Daily ${parsed.time} (${tzShort})`;
    }
    if (parsed.frequency === "weekdays") {
      return zh
        ? `工作日（周一至五）${parsed.time} (${tzShort})`
        : `Weekdays (Mon–Fri) ${parsed.time} (${tzShort})`;
    }
    if (parsed.frequency === "weekly") {
      const days = parsed.weekdays
        .map((d) => (zh ? WEEKDAY_ZH[d] : WEEKDAY_EN[d]))
        .join(zh ? "、" : ", ");
      return zh
        ? `每周${days} ${parsed.time} (${tzShort})`
        : `Weekly (${days}) ${parsed.time} (${tzShort})`;
    }
    return `Cron ${cronExpr} (${tzShort})`;
  }
  if (intervalSecs) {
    if (intervalSecs >= 3600 && intervalSecs % 3600 === 0) {
      const h = intervalSecs / 3600;
      return zh ? `每 ${h} 小时` : `Every ${h}h`;
    }
    if (intervalSecs % 60 === 0) {
      const m = intervalSecs / 60;
      return zh ? `每 ${m} 分钟` : `Every ${m}m`;
    }
    return zh ? `每 ${intervalSecs} 秒` : `Every ${intervalSecs}s`;
  }
  return zh ? "持续推进直到完成" : "Run until done";
}

export function formatRelativeCountdown(
  target: Date,
  zh: boolean,
  now = new Date(),
): string {
  const diffMin = Math.max(
    1,
    Math.round((target.getTime() - now.getTime()) / 60_000),
  );
  if (diffMin < 60) {
    return zh ? `${diffMin} 分钟后` : `in ${diffMin}m`;
  }
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hours < 24) {
    return zh
      ? mins > 0
        ? `${hours}h ${pad2(mins)}m 后`
        : `${hours} 小时后`
      : mins > 0
        ? `in ${hours}h ${pad2(mins)}m`
        : `in ${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const remH = hours % 24;
  return zh
    ? remH > 0
      ? `${days} 天 ${remH} 小时后`
      : `${days} 天后`
    : remH > 0
      ? `in ${days}d ${remH}h`
      : `in ${days}d`;
}

export function formatLocalDateTime(
  date: Date,
  timeZone: string | null,
  zh: boolean,
  now = new Date(),
): string {
  const zone = timeZone || detectBrowserTimezone();
  try {
    const p = zonedParts(date, zone);
    const n = zonedParts(now, zone);
    const tomorrow = zonedParts(new Date(now.getTime() + 86_400_000), zone);
    const hm = `${pad2(p.hour)}:${pad2(p.minute)}`;
    if (p.month === n.month && p.day === n.day) {
      return zh ? `今天 ${hm}` : `Today ${hm}`;
    }
    if (p.month === tomorrow.month && p.day === tomorrow.day) {
      return zh ? `明天 ${hm}` : `Tomorrow ${hm}`;
    }
    return zh ? `${p.month} 月 ${p.day} 日 ${hm}` : `${p.month}/${p.day} ${hm}`;
  } catch {
    return date.toLocaleString();
  }
}

export function formatDurationMs(
  startedAt: string,
  finishedAt: string | null,
): string {
  const s = Date.parse(startedAt);
  const e = finishedAt ? Date.parse(finishedAt) : Date.now();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return "—";
  const sec = Math.max(1, Math.round((e - s) / 1000));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${m}m ${pad2(rem)}s`;
}

export function stripMarkdownPreview(raw: string, maxLen = 220): string {
  const cleaned = raw
    .split("\n")
    .filter(
      (line) =>
        !/^\s*(GOAL_COMPLETE|<GOAL_COMPLETE\/>|GOAL_COMPLETE:)/i.test(line),
    )
    .join(" ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`#>~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen).trimEnd()}…`;
}

export function humanizeToolName(rawName: string, zh: boolean): string {
  const n = rawName.toLowerCase();
  if (n.includes("web_search")) return zh ? "联网检索" : "Web search";
  if (n.includes("web_fetch")) return zh ? "读取网页" : "Reading page";
  if (n.includes("exec_command")) return zh ? "执行脚本" : "Running script";
  if (n.includes("pdfcraft") || n.includes("designcraft"))
    return zh ? "生成 PDF" : "Generating PDF";
  if (n.includes("pptx") || n.includes("deckcraft"))
    return zh ? "生成演示文稿" : "Building slides";
  if (n.includes("gridcraft") || n.includes("excel"))
    return zh ? "生成电子表格" : "Building spreadsheet";
  if (n.includes("wordcraft") || n.includes("docx"))
    return zh ? "生成文档" : "Writing document";
  if (n.includes("read_file")) return zh ? "读取工作区文件" : "Reading file";
  if (n.includes("write_file") || n.includes("edit_file"))
    return zh ? "写入工作区文件" : "Saving file";
  if (n.includes("memory")) return zh ? "查阅长期记忆" : "Checking memory";
  return zh ? "调用扩展能力" : "Running step";
}

export interface NaturalScheduleParsed {
  taskKind?: TaskKind;
  frequency?: RecurringFrequency;
  time?: string;
  weekdays?: number[];
  intervalValue?: number;
  intervalUnit?: "minutes" | "hours";
  timezone?: string;
  deliveryChannelId?: string;
  deliveryChatId?: string;
  title?: string;
  prompt?: string;
  matchedNotes: string[];
}

export function parseNaturalSchedule(
  raw: string,
  channels: readonly ImChannelView[],
  defaultTz: string,
  zh: boolean,
): NaturalScheduleParsed {
  const text = raw.trim();
  const lower = text.toLowerCase();
  const out: NaturalScheduleParsed = { matchedNotes: [] };
  if (!text) return out;

  // Timezone detection
  if (/美西|太平洋|pst|pdt|la|los angeles/i.test(text)) {
    out.timezone = "America/Los_Angeles";
    out.matchedNotes.push(zh ? "美西时间" : "Pacific Time");
  } else if (/美东|纽约|est|edt|new york/i.test(text)) {
    out.timezone = "America/New_York";
    out.matchedNotes.push(zh ? "美东时间" : "Eastern Time");
  } else if (/北京|上海|中国|cst|shanghai|beijing/i.test(text)) {
    out.timezone = "Asia/Shanghai";
    out.matchedNotes.push(zh ? "北京时间" : "China Time");
  } else if (/utc|格林威治/i.test(text)) {
    out.timezone = "UTC";
    out.matchedNotes.push("UTC");
  } else {
    out.timezone = defaultTz;
  }

  // Interval detection
  const ivMatch =
    text.match(
      /(?:每隔?|每)\s*(\d+)\s*(小时|分钟|分|hr|hrs|hour|hours|min|mins|minute|minutes|h|m)\b/i,
    ) ?? lower.match(/every\s+(\d+)\s*(hours?|hrs?|minutes?|mins?|h|m)\b/i);
  if (ivMatch) {
    const val = Math.max(1, Number(ivMatch[1]));
    const unitRaw = (ivMatch[2] ?? "").toLowerCase();
    const isHours = unitRaw.startsWith("小时") || unitRaw.startsWith("h");
    out.taskKind = "recurring";
    out.frequency = "interval";
    out.intervalValue = val;
    out.intervalUnit = isHours ? "hours" : "minutes";
    out.matchedNotes.push(
      zh
        ? `每 ${val} ${isHours ? "小时" : "分钟"}`
        : `Every ${val}${isHours ? "h" : "m"}`,
    );
  } else {
    // Time detection (HH:MM or X点Y分 or 9am/9pm)
    let hour: number | null = null;
    let minute = 0;
    const colonMatch = text.match(/\b(\d{1,2})[:：](\d{2})\b/);
    const zhHourMatch = text.match(
      /(早上|上午|中午|下午|晚上|今晚)?\s*(\d{1,2})\s*点(?:\s*(半|\d{1,2})\s*分?)?/,
    );
    const ampmMatch = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);

    if (colonMatch) {
      hour = Number(colonMatch[1]);
      minute = Number(colonMatch[2]);
      if (/(下午|晚上|pm)/i.test(text) && hour < 12) hour += 12;
    } else if (ampmMatch) {
      hour = Number(ampmMatch[1]) % 12;
      if (ampmMatch[3] === "pm") hour += 12;
      minute = ampmMatch[2] ? Number(ampmMatch[2]) : 0;
    } else if (zhHourMatch) {
      hour = Number(zhHourMatch[2]);
      const meridiem = zhHourMatch[1] ?? "";
      if (
        (meridiem === "下午" || meridiem === "晚上" || meridiem === "今晚") &&
        hour < 12
      ) {
        hour += 12;
      }
      minute =
        zhHourMatch[3] === "半"
          ? 30
          : zhHourMatch[3]
            ? Number(zhHourMatch[3])
            : 0;
    }
    if (
      hour !== null &&
      hour >= 0 &&
      hour <= 23 &&
      minute >= 0 &&
      minute <= 59
    ) {
      out.time = `${pad2(hour)}:${pad2(minute)}`;
      out.matchedNotes.push(out.time);
    }

    // Frequency detection (supports both "周一、周三" and shorthand "每周一三五")
    const zhDays: [RegExp, number][] = [
      [/周日|星期日|星期天|\bsun/i, 0],
      [/周一|星期一|\bmon/i, 1],
      [/周二|星期二|\btue/i, 2],
      [/周三|星期三|\bwed/i, 3],
      [/周四|星期四|\bthu/i, 4],
      [/周五|星期五|\bfri/i, 5],
      [/周六|星期六|\bsat/i, 6],
    ];
    const pickedSet = new Set<number>(
      zhDays.filter(([re]) => re.test(text)).map(([, d]) => d),
    );
    const compactWeekMatch = text.match(
      /每(?:周|星期)([一二三四五六日天、,，\s]+)/,
    );
    if (compactWeekMatch?.[1]) {
      const charMap: Record<string, number> = {
        日: 0,
        天: 0,
        一: 1,
        二: 2,
        三: 3,
        四: 4,
        五: 5,
        六: 6,
      };
      for (const ch of compactWeekMatch[1]) {
        if (ch in charMap) pickedSet.add(charMap[ch]!);
      }
    }
    const pickedDays = Array.from(pickedSet).sort((a, b) => a - b);
    if (/工作日|weekdays?|mon\s*[-–]\s*fri/i.test(text)) {
      out.taskKind = "recurring";
      out.frequency = "weekdays";
      out.matchedNotes.push(zh ? "工作日" : "Weekdays");
    } else if (pickedDays.length > 0) {
      out.taskKind = "recurring";
      out.frequency = "weekly";
      out.weekdays = pickedDays;
      out.matchedNotes.push(zh ? "每周指定日" : "Weekly");
    } else if (/每天|每日|daily|every\s+day/i.test(text) || out.time) {
      out.taskKind = "recurring";
      out.frequency = "daily";
      out.matchedNotes.push(zh ? "每天" : "Daily");
    }
  }

  // IM Channel detection
  const enabledChannels = channels.filter((c) => c.enabled);
  let targetChannel: ImChannelView | undefined;
  if (/telegram|\btg\b|电报/i.test(text)) {
    targetChannel = enabledChannels.find((c) => c.provider === "telegram");
  } else if (/飞书|feishu|lark/i.test(text)) {
    targetChannel = enabledChannels.find((c) => c.provider === "feishu");
  } else if (/微信|wechat/i.test(text)) {
    targetChannel = enabledChannels.find((c) => c.provider === "wechat");
  }
  if (targetChannel) {
    out.deliveryChannelId = targetChannel.id;
    out.deliveryChatId = targetChannel.recent_chats?.[0]?.chat_id ?? "";
    out.matchedNotes.push(targetChannel.name);
  }

  // Derive concise title & clean prompt
  const titleCandidate = text
    .replace(
      /^(每天|每日|每周[一二三四五六日天、,]+|工作日|每隔?\d+[小时分钟]+|daily|weekly|weekdays?)/i,
      "",
    )
    .replace(/(美西|美东|北京|上海|UTC|PST|PDT|EST|CST)\s*/gi, "")
    .replace(/\d{1,2}[:：]\d{2}/g, "")
    .replace(/(早上|上午|中午|下午|晚上)?\s*\d{1,2}\s*点(半|\d{1,2}分?)?/g, "")
    .replace(
      /(?:并)?(?:推送?到|发到|发给|push to|send to)\s*(telegram|tg|飞书|feishu|lark|微信|wechat)/gi,
      "",
    )
    .replace(/^[，,、。\s给帮我请]+/, "")
    .replace(/[并和与，,、。\s]+$/, "")
    .trim();
  if (titleCandidate.length >= 2) {
    out.title = titleCandidate.slice(0, 36);
  }
  out.prompt = text;
  return out;
}

export interface GoalTemplate {
  id: string;
  icon: "news" | "trend" | "doc" | "radar";
  tagZh: string;
  tagEn: string;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
  frequency: RecurringFrequency;
  time: string;
  weekdays?: number[];
  intervalValue?: number;
  intervalUnit?: "minutes" | "hours";
  promptZh: string;
  promptEn: string;
}

export const GOAL_TEMPLATES: readonly GoalTemplate[] = [
  {
    id: "daily-news",
    icon: "news",
    tagZh: "每天 09:00",
    tagEn: "Daily 09:00",
    nameZh: "每日要闻简报",
    nameEn: "Daily news brief",
    descZh: "聚合股市、军事、政治与科技要闻，附权威来源链接推送 IM。",
    descEn:
      "Markets, geopolitics, policy & tech digest with verified source links.",
    frequency: "daily",
    time: "09:00",
    promptZh:
      "检索过去 24 小时权威新闻来源，整理一份 800–1200 字中文「今日要闻」日报，分 📈 股市、⚔️ 军事、🏛 政治、💻 科技四个板块，每板块 3–5 条并附真实可点击链接与关键数字，结尾用一句话总结。直接输出日报正文。",
    promptEn:
      "Search authoritative news from the last 24 hours and deliver a concise daily briefing across Markets, Defense/Geopolitics, Policy, and Tech (3–5 items each with key numbers and verified Markdown links), ending with a one-line takeaway.",
  },
  {
    id: "market-close",
    icon: "trend",
    tagZh: "工作日 16:30",
    tagEn: "Weekdays 16:30",
    nameZh: "美股收盘追踪",
    nameEn: "Market close tracker",
    descZh: "收盘自动汇总三大指数、Mag7 异动与重点财报评级变化。",
    descEn:
      "Closing summary of major US indices, Mag7 moves, earnings & yields.",
    frequency: "weekdays",
    time: "16:30",
    promptZh:
      "检索今日美股收盘行情：汇总标普 500、纳指、道指收盘点位与涨跌幅、核心驱动因素、Mag7（NVDA/AAPL/MSFT/GOOGL/AMZN/META/TSLA）异动、重点财报与大行评级变化，以及美债收益率、原油与黄金变动。全部引用真实数据与链接。",
    promptEn:
      "Summarize today's US market close: S&P 500, Nasdaq, and Dow closing levels & % changes, key drivers, Mag7 moves, notable earnings/analyst rating changes, plus Treasury yields, crude oil, and gold with verified links.",
  },
  {
    id: "weekly-ai-pdf",
    icon: "doc",
    tagZh: "每周一 09:00",
    tagEn: "Mon 09:00",
    nameZh: "AI 周报出 PDF",
    nameEn: "Weekly AI PDF",
    descZh: "汇总一周头部模型与论文进展，排版成 PDF 附件直发手机。",
    descEn:
      "Weekly roundup of frontier AI models & papers exported as a clean PDF.",
    frequency: "weekly",
    time: "09:00",
    weekdays: [1],
    promptZh:
      "检索过去 7 天 AI 模型发布、开源突破、算力芯片与投融资重点动态，先输出精炼中文周报摘要，同时生成一份排版美观的 PDF 周报保存在工作区并作为附件随消息推送。",
    promptEn:
      "Research the last 7 days of frontier AI model releases, open-source milestones, chips, and major deals. Deliver an executive summary and export a cleanly typeset PDF attachment.",
  },
  {
    id: "page-monitor",
    icon: "radar",
    tagZh: "每 2 小时",
    tagEn: "Every 2h",
    nameZh: "网页变更监控",
    nameEn: "Page monitor",
    descZh: "定时巡检指定页面或 GitHub Release，发现更新即刻告警。",
    descEn:
      "Poll a target webpage or GitHub Release feed and alert on updates.",
    frequency: "interval",
    time: "09:00",
    intervalValue: 2,
    intervalUnit: "hours",
    promptZh:
      "检查目标页面或项目的最新动态（请将此处替换为具体 URL 或仓库名），对比上一轮记录：如有新版本发布或重大公告，立即列出变更要点与原文链接；如无变化，仅回复一行「无新增变更」。",
    promptEn:
      "Check the target URL or repository (replace with your target) for new releases or announcements compared with the previous run. Summarize concrete changes with links, or reply concisely if unchanged.",
  },
];
