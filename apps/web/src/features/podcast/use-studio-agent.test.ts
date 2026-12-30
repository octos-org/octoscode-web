import { describe, expect, it } from "vitest";
import type { SessionHydrateResult } from "@octos-org/octoscode-client";
import type { TimelineEntry } from "../timeline/entry-model.ts";
import {
  envelope,
  flush,
  harness,
  hydrate,
  open,
  terminal,
} from "../session/session-record-test-fixture.ts";
import {
  extractPodcastDialogue,
  extractVideoScenePrompt,
  isStudioAgentSessionId,
  projectStudioTimeline,
} from "./use-studio-agent.ts";

describe("use-studio-agent output extractors", () => {
  it("extracts normalized Host A / Host B dialogue from plain, fenced, or Chinese-labeled replies", () => {
    const fenced = [
      "好的，已经按你的要求改写好了：",
      "```text",
      "- **主持人A**：星舰这次试飞最核心的突破是什么？",
      "- **主持人B**：助推器成功回收，发射成本直接改写。",
      "Host A: 对，而且复用节奏一上来，近地轨道格局就变了。",
      "Host B: 一句话总结，航天正从手工作坊走向航班化。",
      "```",
    ].join("\n");

    const parsed = extractPodcastDialogue(fenced);
    expect(parsed).not.toBeNull();
    expect(parsed!.turnCount).toBe(4);
    expect(parsed!.script).toBe(
      [
        "Host A: 星舰这次试飞最核心的突破是什么？",
        "Host B: 助推器成功回收，发射成本直接改写。",
        "Host A: 对，而且复用节奏一上来，近地轨道格局就变了。",
        "Host B: 一句话总结，航天正从手工作坊走向航班化。",
      ].join("\n"),
    );
  });

  it("returns null for purely conversational brainstorming replies so existing scripts are preserved", () => {
    expect(
      extractPodcastDialogue(
        "我觉得可以从发射成本、回收可靠性和中国长征十号方案对比三个角度切入。",
      ),
    ).toBeNull();
  });

  it("strips code fences and prompt labels for MiniMax-H3 video prompts", () => {
    expect(
      extractVideoScenePrompt(
        "```text\n提示词：「金色夕阳下海浪轻拍黑礁石，慢镜头缓缓推近，伴随轻柔海风与远处海鸥声。」\n```",
      ),
    ).toBe(
      "金色夕阳下海浪轻拍黑礁石，慢镜头缓缓推近，伴随轻柔海风与远处海鸥声。",
    );
  });

  it("identifies internal studio agent session IDs to keep main chat sidebars clean", () => {
    expect(isStudioAgentSessionId("studio-podcast-34989e10")).toBe(true);
    expect(isStudioAgentSessionId("studio-video-9e7d0448")).toBe(true);
    expect(
      isStudioAgentSessionId("web-8aa31606-7070-4e56-9926-baa465938a0d"),
    ).toBe(false);
  });
});

describe("projectStudioTimeline", () => {
  it("picks the final post-tool assistant segment in canonical V2 timelines and preserves tool status", () => {
    const timeline: TimelineEntry[] = [
      {
        id: "user:t1",
        turnId: "t1",
        kind: "user",
        title: "You",
        body: "User instruction:\n更口语自然",
        status: "complete",
      },
      {
        id: "assistant:t1:seg0",
        turnId: "t1",
        kind: "assistant",
        title: "Assistant",
        body: "我先查一下最新的调研资料。",
        status: "complete",
      },
      {
        id: "tool:t1:1",
        turnId: "t1",
        kind: "tool",
        title: "workflow_run",
        body: "Searching 12 sources\nDone",
        status: "complete",
      },
      {
        id: "assistant:t1:seg1",
        turnId: "t1",
        kind: "assistant",
        title: "Assistant",
        body: "Host A: 欢迎回来！\nHost B: 今天聊点干货。",
        status: "complete",
        textTerminal: "completed",
      },
      {
        id: "terminal:t1",
        turnId: "t1",
        kind: "system",
        title: "",
        body: "",
        status: "complete",
        latestTurnOutcome: "completed",
        turnSettled: true,
      },
    ];

    const projected = projectStudioTimeline(
      timeline,
      null,
      new Map([["t1", "更口语自然"]]),
      new Map([["t1", "已更新 2 轮双人脚本"]]),
      new Map(),
    );

    expect(projected.messages).toHaveLength(2);
    expect(projected.messages[0]).toEqual({
      id: "u:t1",
      role: "user",
      text: "更口语自然",
    });
    expect(projected.messages[1]).toMatchObject({
      id: "a:t1",
      role: "assistant",
      text: "Host A: 欢迎回来！\nHost B: 今天聊点干货。",
      appliedSummary: "已更新 2 轮双人脚本",
      tools: [{ id: "tool:t1:1", name: "workflow_run", done: true, ok: true }],
    });
    expect(projected.turnOutcome("t1")).toMatchObject({
      status: "completed",
      text: "Host A: 欢迎回来！\nHost B: 今天聊点干货。",
    });
  });

  it("slices legacy single-row pre-tool text using preToolTextOffsets", () => {
    const preTool = "先查资料。";
    const postTool = "Host A: 大家好\nHost B: 开始吧";
    const timeline: TimelineEntry[] = [
      {
        id: "assistant:t2:default",
        turnId: "t2",
        kind: "assistant",
        title: "Assistant",
        body: `${preTool}${postTool}`,
        status: "running",
      },
    ];

    const projected = projectStudioTimeline(
      timeline,
      "t2",
      new Map(),
      new Map(),
      new Map([["t2", preTool.length]]),
    );

    expect(projected.streamingText).toBe(postTool);
  });

  it("reports interrupted and failed outcomes without adding partial assistant turns to history", () => {
    const timeline: TimelineEntry[] = [
      {
        id: "user:t-stop",
        turnId: "t-stop",
        kind: "user",
        title: "You",
        body: "User instruction:\n缩短一点",
        status: "complete",
      },
      {
        id: "assistant:t-stop:default",
        turnId: "t-stop",
        kind: "assistant",
        title: "Assistant",
        body: "Host A: 半截台词",
        status: "complete",
      },
      {
        id: "terminal:t-stop",
        turnId: "t-stop",
        kind: "system",
        title: "",
        body: "This turn was stopped before it completed.",
        status: "complete",
        latestTurnOutcome: "interrupted",
        turnSettled: true,
      },
      {
        id: "terminal:t-err",
        turnId: "t-err",
        kind: "system",
        title: "",
        body: "Upstream provider returned 502",
        status: "error",
        latestTurnOutcome: "failed",
        turnSettled: true,
      },
    ];

    const projected = projectStudioTimeline(
      timeline,
      null,
      new Map(),
      new Map(),
      new Map(),
    );

    expect(projected.turnOutcome("t-stop")).toMatchObject({
      status: "interrupted",
      text: "",
    });
    expect(projected.turnOutcome("t-err")).toMatchObject({
      status: "failed",
      text: "",
      errorMessage: "Upstream provider returned 502",
    });
    // Only the user message is listed; interrupted partial output is excluded.
    expect(projected.messages).toEqual([
      { id: "u:t-stop", role: "user", text: "缩短一点" },
    ]);
  });
});

describe("Studio session lifecycle on SessionRecordManager", () => {
  it("shares reconnect recovery and hydration with main sessions while staying hidden from sidebar badges", async () => {
    const h = harness({ presentation: true });
    const main = await open(h, "web-main");
    h.manager.select(main.scope);

    const studioId = "studio-podcast-a1b2c3d4";
    const studio = await open(h, studioId);
    expect(isStudioAgentSessionId(studio.scope.sessionId)).toBe(true);
    expect(isStudioAgentSessionId(main.scope.sessionId)).toBe(false);

    // Enqueue a Studio turn while main stays selected
    expect(
      studio.controller.enqueueTurn({
        turnId: "pod-t1",
        text: "User instruction:\n聊聊太空算力",
      }),
    ).toBe(true);
    h.client.emit(
      envelope(studioId, "pod-t1", 2, "assistant_delta", {
        text: "Host A: 今天聊太空算力。\n",
      }),
    );

    // Transport disconnects mid-turn and then reconnects; SessionRecordManager
    // recovers BOTH main and Studio records and hydrates the finished reply.
    h.client.setStatus("disconnected");
    expect(studio.runtime.currentAuthority()).toBeNull();

    const hydratedScript =
      "Host A: 今天聊太空算力。\nHost B: 散热和辐射确实是两大硬骨头。";
    const studioHydrate: SessionHydrateResult = hydrate(studioId, {
      cursor: { stream: studioId, seq: 8 },
      turns: [{ turn_id: "pod-t1", state: "completed" }],
      messages: [
        {
          seq: 1,
          role: "user",
          content: "User instruction:\n聊聊太空算力",
          turn_id: "pod-t1",
          persisted_at: "",
          media: [],
        },
        {
          seq: 2,
          role: "assistant",
          content: hydratedScript,
          turn_id: "pod-t1",
          persisted_at: "",
          media: [],
        },
      ],
    });
    h.client.hydratedFor = (id) =>
      id === studioId ? studioHydrate : hydrate(id);
    h.client.setStatus("connected");
    const recovered = await h.manager.recoverRecords(
      new AbortController().signal,
    );
    expect(recovered.map((r) => r.state)).toEqual(["rehydrated", "rehydrated"]);

    const projected = projectStudioTimeline(
      studio.timeline,
      studio.controller.queueSnapshot().active?.turnId ?? null,
      new Map([["pod-t1", "聊聊太空算力"]]),
      new Map(),
      new Map(),
    );
    expect(projected.turnOutcome("pod-t1")).toMatchObject({
      status: "completed",
      text: hydratedScript,
    });
    expect(extractPodcastDialogue(hydratedScript)?.turnCount).toBe(2);
    // Main presentation view stayed isolated from Studio events
    expect(h.view.timeline).toEqual([]);

    // Verify clean interruption on a follow-up Studio turn
    expect(
      studio.controller.enqueueTurn({
        turnId: "pod-t2",
        text: "User instruction:\n继续扩展",
      }),
    ).toBe(true);
    h.client.emit(
      envelope(studioId, "pod-t2", 9, "assistant_delta", {
        text: "Host A: 未写完",
      }),
    );
    const interruptPromise = studio.controller.interrupt();
    h.client.emit(
      envelope(studioId, "pod-t2", 10, "turn_terminal", {
        outcome: "interrupted",
      }),
    );
    await interruptPromise;
    await flush();

    const afterStop = projectStudioTimeline(
      studio.timeline,
      studio.controller.queueSnapshot().active?.turnId ?? null,
      new Map(),
      new Map(),
      new Map(),
    );
    expect(afterStop.turnOutcome("pod-t2")?.status).toBe("interrupted");
    expect(
      h.client.opens.some((o) => o.session_id === studioId && o.after),
    ).toBe(true);
    // Smoke-free cleanup
    h.client.emit(terminal("web-main", "noop", 1));
    h.manager.suspendRecords();
  });
});
