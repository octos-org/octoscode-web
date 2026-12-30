import { note } from "../../../../test-fixtures/notebook.ts";
import { row, tool, turnEnd } from "./timeline.ts";
import type { StudioDraftScope } from "../features/podcast/studio-draft-store.ts";
/** Shared input to note allocation, Studio streaming and saved media drafts. */
export const research = {
  id: "n1",
  title: "[Studio: Deep Research] Giant Report",
  markdown: "Orbital radiator thermal rejection analysis.\n\n".repeat(250),
};
export const supporting = [
  {
    id: "n2",
    title: "Thermal Math",
    markdown: "340 W/m^2 radiator flux at 300 K.",
  },
  {
    id: "n3",
    title: "Eclipse Margin",
    markdown: "LEO eclipse cycles require 40% battery margin.",
  },
  {
    id: "n4",
    title: "Launch Economics",
    markdown: "Starship launch cost below $200/kg unlocks scale.",
  },
];

export const podcast = {
  title: "Space Compute",
  content: "Host A: 欢迎回来！\nHost B: 今天聊点干货。",
  noteContext: {
    title: research.title,
    notes: [research, ...supporting],
    count: 1 + supporting.length,
  },
};
export const video = {
  title: "Sunset",
  content:
    "金色夕阳下海浪轻拍黑礁石，慢镜头缓缓推近，伴随轻柔海风与远处海鸥声。",
  sessionId: "studio-video-9e7d0448",
  noteContext: null,
};

export const selectedSourceIds = ["src_1"];
export const hybrid = {
  language: "en",
  currentGroundingMode: "hybrid",
  selectedSourceIds: [],
} as const;
export const zh = { ...hybrid, language: "zh" } as const;
export const strict = {
  ...zh,
  currentGroundingMode: "strict_sources",
} as const;
export const active = { ...strict, language: "en", selectedSourceIds } as const;
export const open = { ...hybrid, currentGroundingMode: "open" } as const;
export const notes = [
  note,
  { ...note, id: "n2", title: "Finding B", content_markdown: "Key finding B." },
];

export const scope: StudioDraftScope = {
  kind: "podcast",
  endpoint: "https://core.test",
  profileId: "default",
  workspaceRoot: "/work",
};

export const sessionId = "studio-podcast-a1b2c3d4";
export const command = (text: string) => "User instruction:\n" + text;
export const errorMessage = "Upstream provider returned 502";
export const partial = "Host A: 半截台词";
export const interrupted = "缩短一点";
export function incomplete() {
  return [
    row("user", command(interrupted)),
    row("assistant", partial, { id: "assistant:t1:default" }),
    turnEnd("t1", "interrupted", "This turn was stopped before it completed."),
    turnEnd("t2", "failed", errorMessage),
  ];
}
export function recording() {
  const label = "更口语自然";
  const appliedSummary = "已更新 2 轮双人脚本";
  const id = "tool:t1:1";
  const name = "workflow_run";
  const body = "Searching 12 sources\nDone";
  const entries = [
    row("user", command(label)),
    row("assistant", "我先查一下最新的调研资料。", { id: "assistant:t1:seg0" }),
    tool(name, {}, { id, body }),
    row("assistant", podcast.content, {
      id: "assistant:t1:seg1",
      textTerminal: "completed",
    }),
    turnEnd("t1", "completed"),
  ];

  return { entries, label, appliedSummary, id, name };
}
export const launchDialogue = `Host A: 星舰这次试飞最核心的突破是什么？
Host B: 助推器成功回收，发射成本直接改写。
Host A: 对，而且复用节奏一上来，近地轨道格局就变了。
Host B: 一句话总结，航天正从手工作坊走向航班化。`;
const mixed = launchDialogue
  .replace("Host A: ", "- **主持人A**：")
  .replace("Host B: ", "- **主持人B**：");
export const fenced =
  "好的，已经按你的要求改写好了：\n```text\n" + mixed + "\n```";
