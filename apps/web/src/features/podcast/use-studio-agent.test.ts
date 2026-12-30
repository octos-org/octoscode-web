import { expect, it } from "vitest";
import { message } from "../../../../../test-fixtures/hydrate.ts";
import { row, tool, turnEnd } from "../../test-fixtures/timeline.ts";
import * as sessions from "../session/session-record-test-fixture.ts";
import {
  extractPodcastDialogue as dialogue,
  extractVideoScenePrompt,
  isStudioAgentSessionId as isStudio,
  projectStudioTimeline as project,
} from "./use-studio-agent.ts";

it("normalizes mixed Chinese and English dialogue while leaving brainstorming alone", () => {
  const script = [
    "Host A: 星舰这次试飞最核心的突破是什么？",
    "Host B: 助推器成功回收，发射成本直接改写。",
    "Host A: 对，而且复用节奏一上来，近地轨道格局就变了。",
    "Host B: 一句话总结，航天正从手工作坊走向航班化。",
  ].join("\n");
  const mixed = script
    .replace("Host A: ", "- **主持人A**：")
    .replace("Host B: ", "- **主持人B**：");
  const fenced = [
    "好的，已经按你的要求改写好了：",
    "```text",
    mixed,
    "```",
  ].join("\n");
  expect(dialogue(fenced)).toMatchObject({ turnCount: 4, script });
  expect(
    dialogue("可以从发射成本、回收可靠性和长征十号方案对比三个角度切入。"),
  ).toBeNull();
});

it("strips labels and fences from MiniMax-H3 prompts", () => {
  const scene =
    "金色夕阳下海浪轻拍黑礁石，慢镜头缓缓推近，伴随轻柔海风与远处海鸥声。";
  const prompt = ["```text", "提示词：「" + scene + "」", "```"].join("\n");
  expect(extractVideoScenePrompt(prompt)).toBe(scene);
});

const script = "Host A: 欢迎回来！\nHost B: 今天聊点干货。";
const command = (text: string) => "User instruction:\n" + text;
const empty = new Map();

it("projects only the final V2 assistant segment, with tool status and applied summary", () => {
  const label = "更口语自然";
  const appliedSummary = "已更新 2 轮双人脚本";
  const entries = [
    row("user", command(label)),
    row("assistant", "我先查一下最新的调研资料。", { id: "assistant:t1:seg0" }),
    tool(
      "workflow_run",
      {},
      { id: "tool:t1:1", body: "Searching 12 sources\nDone" },
    ),
    row("assistant", script, {
      id: "assistant:t1:seg1",
      textTerminal: "completed",
    }),
    turnEnd("t1", "completed"),
  ];
  const labels = new Map([["t1", label]]);
  const summaries = new Map([["t1", appliedSummary]]);
  const result = project(entries, null, labels, summaries, empty);
  expect(result.messages).toEqual([
    { id: "u:t1", role: "user", text: label },
    expect.objectContaining({
      id: "a:t1",
      role: "assistant",
      text: script,
      appliedSummary,
      tools: [
        expect.objectContaining({
          id: "tool:t1:1",
          name: "workflow_run",
          done: true,
          ok: true,
        }),
      ],
    }),
  ]);
  expect(result.turnOutcome("t1")).toMatchObject({
    status: "completed",
    text: script,
  });
});

it("uses the legacy tool offset to slice a running single-row reply", () => {
  const prefix = "先查资料。";
  const live = row("assistant", prefix + script, {
    id: "assistant:t1:default",
    status: "running",
  });
  const offsets = new Map([["t1", prefix.length]]);
  expect(project([live], "t1", empty, empty, offsets).streamingText).toBe(
    script,
  );
});

it("reports interruption and failure without saving partial output", () => {
  const errorMessage = "Upstream provider returned 502";
  const entries = [
    row("user", command("缩短一点")),
    row("assistant", "Host A: 半截台词", { id: "assistant:t1:default" }),
    turnEnd("t1", "interrupted", "This turn was stopped before it completed."),
    turnEnd("t2", "failed", errorMessage),
  ];
  const result = project(entries, null, empty, empty, empty);
  expect(result.turnOutcome("t1")).toMatchObject({
    status: "interrupted",
    text: "",
  });
  expect(result.turnOutcome("t2")).toMatchObject({
    status: "failed",
    text: "",
    errorMessage,
  });
  // Interrupted partial output is excluded. Only the user message survives.
  expect(result.messages).toEqual([
    { id: "u:t1", role: "user", text: "缩短一点" },
  ]);
});

it("recovers Studio beside the selected chat and interrupts a follow-up independently", async () => {
  const h = sessions.harness({ presentation: true });
  const { manager, client } = h;
  const main = await sessions.open(
    h,
    "web-8aa31606-7070-4e56-9926-baa465938a0d",
  );
  manager.select(main.scope);
  const id = "studio-podcast-a1b2c3d4";
  const studio = await sessions.open(h, id);
  const { controller } = studio;
  expect(isStudio(studio.scope.sessionId)).toBe(true);
  expect(isStudio("studio-video-9e7d0448")).toBe(true);
  expect(isStudio(main.scope.sessionId)).toBe(false);

  // Start a Studio turn while main stays selected.
  function start(turnId: string, text: string, seq: number, partial: string) {
    expect(controller.enqueueTurn({ turnId, text: command(text) })).toBe(true);
    client.emit(
      sessions.envelope(id, turnId, seq, "assistant_delta", { text: partial }),
    );
  }
  const label = "聊聊太空算力";
  start("t1", label, 2, "Host A: 欢迎回来！\n");

  // A mid-turn disconnect must recover both records and hydrate the finished reply.
  client.setStatus("disconnected");
  expect(studio.runtime.currentAuthority()).toBeNull();
  const completed = sessions.hydrate(id, {
    cursor: { stream: id, seq: 8 },
    turns: [{ turn_id: "t1", state: "completed" }],
    messages: [
      message(1, "user", command(label), { turn_id: "t1" }),
      message(2, "assistant", script, { turn_id: "t1" }),
    ],
  });
  client.hydratedFor = (key) =>
    key === id ? completed : sessions.hydrate(key);
  client.setStatus("connected");
  const recovered = await manager.recoverRecords(new AbortController().signal);
  expect(recovered.map((r) => r.state)).toEqual(["rehydrated", "rehydrated"]);
  function outcome(turnId: string) {
    const active = controller.queueSnapshot().active?.turnId ?? null;
    const labels = new Map([["t1", label]]);
    return project(studio.timeline, active, labels, empty, empty).turnOutcome(
      turnId,
    );
  }
  expect(outcome("t1")).toMatchObject({ status: "completed", text: script });
  expect(dialogue(script)?.turnCount).toBe(2);
  // The main view stays isolated from Studio events.
  expect(h.view.timeline).toEqual([]);

  // Interrupt the follow-up before its reply is complete.
  start("t2", "继续扩展", 9, "Host A: 未写完");
  const interrupt = controller.interrupt();
  client.emit(
    sessions.envelope(id, "t2", 10, "turn_terminal", {
      outcome: "interrupted",
    }),
  );
  await interrupt;
  await sessions.flush();
  expect(outcome("t2")?.status).toBe("interrupted");
  expect(client.opens.some((o) => o.session_id === id && o.after)).toBe(true);
  // Release both records.
  client.emit(sessions.terminal(main.scope.sessionId, "noop", 1));
  manager.suspendRecords();
});
