import * as sample from "../../test-fixtures/studio.ts";
import { expect, it } from "vitest";
import { row, stage } from "../../test-fixtures/timeline.ts";
import * as sessions from "../session/session-record-test-fixture.ts";
import {
  extractPodcastDialogue as dialogue,
  extractVideoPromptUpdate,
  extractVideoScenePrompt,
  isStudioAgentSessionId as isStudio,
  projectStudioTimeline as project,
} from "./use-studio-agent.ts";

const { sessionId: id, command, video } = sample;

it("normalizes mixed Chinese and English dialogue while leaving brainstorming alone", () => {
  expect(dialogue(sample.fenced)).toMatchObject({
    turnCount: 4,
    script: sample.launchDialogue,
  });
  expect(
    dialogue("可以从发射成本、回收可靠性和长征十号方案对比三个角度切入。"),
  ).toBeNull();
});

it("strips labels and fences from MiniMax-H3 prompts", () => {
  const scene = sample.clip.prompt;
  const prompt = ["```text", "提示词：「" + scene + "」", "```"].join("\n");
  expect(extractVideoScenePrompt(prompt)).toBe(scene);
  // Multiline storyboards retain headings, dialogue and internal quotes.
  const { storyboard } = sample;
  expect(extractVideoScenePrompt("```text\n" + storyboard + "\n```")).toBe(
    storyboard,
  );
});

it("distinguishes conversational video research replies from prompt updates", () => {
  expect(
    extractVideoPromptUpdate(
      "2026 年的标志性事件包括：1. 全球 AI 智能体大规模落地；2. 新一轮登月任务推进。你想聚焦哪个切面？",
    ),
  ).toBeNull();

  const tagged = extractVideoPromptUpdate(
    "我查了 2026 年的几个关键瞬间，并据此改写了 10 秒分镜：\n\n<video_prompt>\n【核心创意】16:9 纪实快切回顾 2026。\n【画面过程】0–5 秒：火箭点火。\n【声音与约束】引擎轰鸣。\n</video_prompt>",
  );
  expect(tagged).toEqual({
    commentary: "我查了 2026 年的几个关键瞬间，并据此改写了 10 秒分镜：",
    prompt:
      "【核心创意】16:9 纪实快切回顾 2026。\n【画面过程】0–5 秒：火箭点火。\n【声音与约束】引擎轰鸣。",
  });

  const partial = extractVideoPromptUpdate(
    "先说明思路：\n<video_prompt>\n【核心创意】测试流式",
    { allowPartial: true },
  );
  expect(partial?.prompt).toBe("【核心创意】测试流式");

  const bareH3 = extractVideoPromptUpdate(
    "【核心创意】16:9 海岸日落。\n【画面过程】0–5 秒：慢推镜头。",
  );
  expect(bareH3?.prompt).toContain("【核心创意】16:9 海岸日落。");
});

const script = sample.podcast.content;
const empty = new Map();
const first = (label: string) => new Map([["t1", label]]);

it("projects only the final V2 assistant segment, with tool status and applied summary", () => {
  const { entries, label, appliedSummary, id, name } = sample.recording();
  expect(stage(entries, { turnEnded: true }).isLive).toBe(false);
  const labels = first(label);
  const summaries = first(appliedSummary);
  const result = project(entries, null, labels, summaries, empty);
  const tools = [{ id, name, done: true, ok: true }];
  expect(result.messages).toHaveLength(2);
  expect(result.messages[0]).toEqual({ id: "u:t1", role: "user", text: label });
  expect(result.messages[1]).toMatchObject({
    id: "a:t1",
    role: "assistant",
    text: script,
    appliedSummary,
    tools,
  });
  const completed = { status: "completed", text: script };
  expect(result.turnOutcome("t1")).toMatchObject(completed);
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
  const entries = sample.incomplete();
  const result = project(entries, null, empty, empty, empty);
  expect(result.turnOutcome("t1")).toMatchObject({
    status: "interrupted",
    text: "",
  });
  expect(result.turnOutcome("t2")).toMatchObject({
    status: "failed",
    text: "",
    errorMessage: sample.errorMessage,
  });
  // Interrupted partial output is excluded. Only the user message survives.
  expect(result.messages).toEqual([
    { id: "u:t1", role: "user", text: sample.interrupted },
  ]);
});

it("recovers Studio beside the selected chat and interrupts a follow-up independently", async () => {
  const h = sessions.harness({ presentation: true });
  const { manager, client } = h;
  const mainId = "web-8aa31606-7070-4e56-9926-baa465938a0d";
  const main = await sessions.open(h, mainId);
  manager.select(main.scope);

  const studio = await sessions.open(h, id);
  const { controller } = studio;
  expect(isStudio(studio.scope.sessionId)).toBe(true);
  expect(isStudio(video.sessionId)).toBe(true);
  expect(isStudio(main.scope.sessionId)).toBe(false);

  // Start a Studio turn while main stays selected.
  function start(turnId: string, text: string, seq: number, partial: string) {
    expect(controller.enqueueTurn({ turnId, text: command(text) })).toBe(true);
    client.emit(sessions.delta(id, turnId, seq, partial));
  }
  const label = "聊聊太空算力";
  start("t1", label, 2, "Host A: 欢迎回来！\n");

  // A mid-turn disconnect must recover both records and hydrate the finished reply.
  client.setStatus("disconnected");
  expect(studio.runtime.currentAuthority()).toBeNull();
  client.setHistory(
    id,
    sessions.turnHistory(id, 8, "t1", command(label), script),
  );
  const recovered = await h.recover();
  expect(recovered.map((r) => r.state)).toEqual(["rehydrated", "rehydrated"]);
  function outcome(turnId: string) {
    const active = controller.queueSnapshot().active?.turnId ?? null;
    const labels = first(label);
    return project(studio.timeline, active, labels, empty, empty).turnOutcome(
      turnId,
    );
  }
  expect(outcome("t1")).toMatchObject({ status: "completed", text: script });
  expect(dialogue(script)?.turnCount).toBe(sample.episode.turn_count);
  // The main view stays isolated from Studio events.
  expect(h.view.timeline).toEqual([]);

  // Interrupt the follow-up before its reply is complete.
  start("t2", "继续扩展", 9, "Host A: 未写完");
  const interrupt = controller.interrupt();
  client.emit(sessions.terminal(id, "t2", 10, "interrupted"));
  await interrupt;
  await sessions.flush();
  expect(outcome("t2")?.status).toBe("interrupted");
  expect(client.opens.some((o) => o.session_id === id && o.after)).toBe(true);
  // Release both records.
  client.emit(sessions.terminal(main.scope.sessionId, "noop", 1));
  manager.suspendRecords();
});
