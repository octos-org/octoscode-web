import { describe, expect, it } from "vitest";
import type { ImChannelView } from "@octos-org/octospace-client/im-channels";
import {
  buildCronFromForm,
  computeNextCronRuns,
  formatScheduleHuman,
  humanizeToolName,
  parseCronToForm,
  parseNaturalSchedule,
  stripMarkdownPreview,
  validateFiveFieldCron,
} from "./goal-schedule.ts";

describe("goal-schedule helpers", () => {
  it("round-trips daily, weekdays, weekly, and custom cron expressions", () => {
    expect(buildCronFromForm("daily", "10:20", [], "")).toBe("20 10 * * *");
    expect(parseCronToForm("20 10 * * *")).toMatchObject({
      frequency: "daily",
      time: "10:20",
    });

    expect(buildCronFromForm("weekdays", "16:30", [], "")).toBe(
      "30 16 * * 1-5",
    );
    expect(parseCronToForm("30 16 * * 1-5")).toMatchObject({
      frequency: "weekdays",
      time: "16:30",
    });

    expect(buildCronFromForm("weekly", "09:00", [5, 1, 3], "")).toBe(
      "0 9 * * 1,3,5",
    );
    expect(parseCronToForm("0 9 * * 1,3,5")).toMatchObject({
      frequency: "weekly",
      time: "09:00",
      weekdays: [1, 3, 5],
    });

    expect(validateFiveFieldCron("20 10 * * *")).toBeNull();
    expect(validateFiveFieldCron("0 20 10 * * *")).not.toBeNull();
    expect(validateFiveFieldCron("61 10 * * *")).not.toBeNull();
  });

  it("computes upcoming runs in local IANA timezone across PST/PDT", () => {
    // 2026-12-31 18:00 UTC = 10:00 PST in America/Los_Angeles
    const from = new Date("2026-12-31T18:00:00Z");
    const runs = computeNextCronRuns(
      "20 10 * * *",
      "America/Los_Angeles",
      2,
      from,
    );
    expect(runs).toHaveLength(2);
    expect(runs[0]!.toISOString()).toBe("2026-12-31T18:20:00.000Z");
    expect(runs[1]!.toISOString()).toBe("2027-01-01T18:20:00.000Z");
  });

  it("parses Chinese and English natural schedule phrases and targets enabled IM channels", () => {
    const channels: ImChannelView[] = [
      {
        id: "im_tg_1",
        owner_user_id: "local",
        profile_id: "local",
        provider: "telegram",
        name: "Telegram Bot",
        enabled: true,
        workspace_root: "/tmp",
        permission_profile: "full",
        require_mention_in_groups: true,
        polling_enabled: true,
        allowed_senders: [],
        credentials: {
          has_app_secret: false,
          has_bot_token: true,
          has_signing_secret: false,
          has_verification_token: false,
          has_encrypt_key: false,
        },
        recent_chats: [
          { chat_id: "8516089817", last_sender_name: "Yue", last_active_at: 1 },
        ],
        webhook_path: "/wh",
        stats: {
          messages_received: 1,
          replies_sent: 1,
          polling_active: true,
          connection_state: "polling",
        },
        created_at: 1,
        updated_at: 1,
      },
    ];

    const parsed = parseNaturalSchedule(
      "每天美西 10:20 汇总股市与科技要闻推到 Telegram",
      channels,
      "Asia/Shanghai",
      true,
    );
    expect(parsed.taskKind).toBe("recurring");
    expect(parsed.frequency).toBe("daily");
    expect(parsed.time).toBe("10:20");
    expect(parsed.timezone).toBe("America/Los_Angeles");
    expect(parsed.deliveryChannelId).toBe("im_tg_1");
    expect(parsed.deliveryChatId).toBe("8516089817");

    const iv = parseNaturalSchedule(
      "Every 2 hours check release notes",
      channels,
      "UTC",
      false,
    );
    expect(iv.frequency).toBe("interval");
    expect(iv.intervalValue).toBe(2);
    expect(iv.intervalUnit).toBe("hours");

    const weekly = parseNaturalSchedule(
      "每周一三五美西 09:30 追踪 AI 模型发布并推送到 Telegram",
      channels,
      "America/Los_Angeles",
      true,
    );
    expect(weekly.frequency).toBe("weekly");
    expect(weekly.weekdays).toEqual([1, 3, 5]);
    expect(weekly.title).toBe("追踪 AI 模型发布");
  });

  it("strips markdown & GOAL_COMPLETE noise and humanizes tool names", () => {
    expect(
      stripMarkdownPreview(
        "**今日要闻** [来源](https://example.com)\nGOAL_COMPLETE",
      ),
    ).toBe("今日要闻 来源");
    expect(humanizeToolName("mcp__web-tools__web_search", true)).toBe(
      "联网检索",
    );
    expect(humanizeToolName("exec_command", false)).toBe("Running script");
    expect(
      formatScheduleHuman("30 16 * * 1-5", null, "America/Los_Angeles", true),
    ).toContain("工作日（周一至五）16:30");
    expect(
      formatScheduleHuman(null, 180, null, true, {
        kind: "calendar_upcoming",
        connector_id: "google-calendar-mcp",
        lead_mins: 15,
      }),
    ).toContain("会前 15 分钟提醒");
    expect(
      formatScheduleHuman(null, 300, null, false, {
        kind: "mcp_poll",
        connector_id: "google-gmail-mcp",
        tool_name: "list_messages",
      }),
    ).toContain("MCP poll · list_messages");
    expect(
      formatScheduleHuman(null, null, null, true, {
        kind: "webhook",
        provider: "github",
      }),
    ).toContain("Webhook 回调触发 · github");
  });
});
