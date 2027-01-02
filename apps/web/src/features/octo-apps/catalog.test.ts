import { describe, expect, it } from "vitest";
import {
  OCTO_APPS,
  defaultValuesForApp,
  parseGitHubRepoSlug,
  resolveMcpDependency,
} from "./catalog.ts";

describe("octo-apps catalog", () => {
  it("parses GitHub owner/repo slugs and full URLs", () => {
    expect(parseGitHubRepoSlug("octos-org/octospace")).toEqual({
      owner: "octos-org",
      repo: "octospace",
    });
    expect(
      parseGitHubRepoSlug("https://github.com/octos-org/octos.git"),
    ).toEqual({
      owner: "octos-org",
      repo: "octos",
    });
    expect(parseGitHubRepoSlug("not-a-repo")).toBeNull();
  });

  it("compiles GitHub PR Sentinel into a zero-LLM McpPoll list_pull_requests goal", () => {
    const app = OCTO_APPS.find((a) => a.id === "github-pr-sentinel")!;
    const dep = resolveMcpDependency(app, [
      {
        id: "mcp_gh_1",
        name: "github-mcp",
        status: "connected",
        enabled: true,
        tools: ["list_pull_requests"],
      },
    ]);
    expect(dep?.connected).toBe(true);
    const values = {
      ...defaultValuesForApp(app, true),
      repo: "https://github.com/octos-org/octospace",
      pollMins: "1",
      ignoreDraft: true,
    };
    expect(app.validate?.(values, true)).toBeNull();
    const draft = app.compile({
      values,
      connector: dep!.connector,
      deliveryChannelId: "im_tg_1",
      deliveryChatId: "12345",
      workspaceRoot: "/Users/ychen/notebook",
      timezone: "America/Los_Angeles",
      zh: true,
    });
    expect(draft.intervalSecs).toBe(60);
    expect(draft.trigger).toEqual({
      kind: "mcp_poll",
      connector_id: "mcp_gh_1",
      tool_name: "list_pull_requests",
      arguments: {
        owner: "octos-org",
        repo: "octospace",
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
    });
    expect(draft.prompt).toContain("GOAL_NO_NOTIFY");
    expect(draft.deliveryChannelId).toBe("im_tg_1");
  });

  it("compiles Calendar Pre-Brief and GitHub Webhook apps cleanly", () => {
    const cal = OCTO_APPS.find((a) => a.id === "calendar-pre-brief")!;
    const calDraft = cal.compile({
      values: { leadMins: "15" },
      connector: {
        id: "mcp_cal",
        name: "google-calendar-mcp",
        status: "connected",
        enabled: true,
        tools: ["list_events"],
      },
      deliveryChannelId: null,
      deliveryChatId: null,
      workspaceRoot: null,
      timezone: "America/Los_Angeles",
      zh: false,
    });
    expect(calDraft.trigger).toEqual({
      kind: "calendar_upcoming",
      connector_id: "mcp_cal",
      lead_mins: 15,
    });

    const wh = OCTO_APPS.find((a) => a.id === "github-ci-medic")!;
    const whDraft = wh.compile({
      values: { eventType: "pull_request.opened,workflow_run.failure" },
      connector: null,
      deliveryChannelId: "im_1",
      deliveryChatId: null,
      workspaceRoot: null,
      timezone: "UTC",
      zh: true,
    });
    expect(whDraft.trigger).toEqual({
      kind: "webhook",
      provider: "github",
      event_filter: ["pull_request.opened", "workflow_run.failure"],
    });

    const gmail = OCTO_APPS.find((a) => a.id === "gmail-vip-radar")!;
    const gmailDraft = gmail.compile({
      values: { vipFilter: "invoice", pollMins: "5" },
      connector: {
        id: "mcp_gm",
        name: "google-gmail-mcp",
        status: "connected",
        enabled: true,
        tools: ["list_drafts", "search_threads", "get_thread"],
      },
      deliveryChannelId: "im_1",
      deliveryChatId: null,
      workspaceRoot: null,
      timezone: "UTC",
      zh: true,
    });
    expect(gmailDraft.trigger).toEqual({
      kind: "mcp_poll",
      connector_id: "mcp_gm",
      tool_name: "search_threads",
      arguments: {
        query: "is:unread -category:promotions -category:social",
        pageSize: 15,
        view: "THREAD_VIEW_MINIMAL",
      },
      match_contains: "invoice",
    });
  });
});
