import type {
  PodcastRecord,
  VideoRecord,
} from "@octos-org/octospace-client/media-proxy";
import { note } from "../../../../test-fixtures/notebook.ts";
import { row, tool, turnEnd } from "./timeline.ts";
import type { H3DirectorPromptInput } from "../features/video/h3-director.ts";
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
  title: "Space Data Centers",
  content: "Host A: 欢迎回来！\nHost B: 今天聊点干货。",
  noteContext: {
    title: research.title,
    notes: [research, ...supporting],
    count: 1 + supporting.length,
  },
};
export const video = {
  title: "雨夜京都古巷灯笼",
  content:
    "雨夜京都古巷，灯笼映在潮湿的石板路上，镜头缓缓推进，远处可闻细雨声。",
  sessionId: "studio-video-9e7d0448",
  noteContext: null,
};

/** Studio results for the same drafts after publishing to the Library. */
export const episode: PodcastRecord = {
  id: "pod_1",
  title: `[Audio Overview] ${podcast.title}`,
  handle: "h_pod_1",
  filename: "pod_1.mp3",
  mime_type: "audio/mpeg",
  size_bytes: 1_200_000,
  duration_sec: 142,
  turn_count: podcast.content.split("\n").length,
  host_a_label: "杨幂",
  host_b_label: "窦文涛",
  turns: [],
  created_at: 1_760_000_000,
};
export const clip: VideoRecord = {
  id: "vid_1",
  title: video.title,
  prompt: video.content,
  handle: "h_vid_1",
  filename: "vid_1.mp4",
  mime_type: "video/mp4",
  size_bytes: 10_200_000,
  model: "minimax-h3",
  tier: "realtime_hd",
  out_res: "1536x896",
  work_res: "768x448",
  frames: 124,
  clip_s: 5.2,
  total_s: 12.3,
  seed: 42,
  steps: 2,
  sr_mode: "ane",
  created_at: 1_760_000_100,
};

/** A generated storyboard can be extracted and reused as a director reference. */
export const storyboard = [
  "【核心创意】10秒，16:9 横版赛博雨夜短片。",
  "【画面过程】0-5秒：全景，霓虹招牌亮起文字：“OCTOSPACE”。",
  "5-10秒：硬切特写，她说：“任务开始。”",
  "非叙事性音乐：N/A",
].join("\n");
export const tram: H3DirectorPromptInput = {
  targetLang: "chinese",
  seconds: 10,
  pacing: "auto",
  audioMode: "ambient_only",
  networkPolicyInstruction: "Network allowed.",
  title: "雨夜电车",
  instruction: "把雨夜老电车改写成三段电影分镜",
};
export const fox: H3DirectorPromptInput = {
  targetLang: "english",
  seconds: 8,
  pacing: "single_take",
  audioMode: "ambient_only",
  networkPolicyInstruction: "Network blocked.",
  currentPrompt: "A fox walks across a snowy wooden bridge at dawn.",
};
export const cafe: H3DirectorPromptInput = {
  targetLang: "chinese",
  seconds: 15,
  pacing: "fast_cuts",
  audioMode: "dialogue",
  networkPolicyInstruction: "Network allowed.",
  styleBlueprint: {
    title: "傍晚电车 · 杏橙手绘涂鸦变形",
    prompt: storyboard,
  },
  instruction: "把主体换成上海外滩深夜咖啡馆",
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
