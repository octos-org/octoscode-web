import { describe, expect, it } from "vitest";
import { extractVideoScenePrompt } from "../podcast/use-studio-agent.ts";
import { buildH3DirectorPrompt } from "./h3-director.ts";

describe("MiniMax-H3 video director prompt builder", () => {
  it("enforces Chinese timestamped storyboard & no-BGM line for ambient_only mode", () => {
    const prompt = buildH3DirectorPrompt({
      targetLang: "chinese",
      seconds: 10,
      pacing: "auto",
      audioMode: "ambient_only",
      networkPolicyInstruction: "Network allowed.",
      title: "雨夜电车",
      instruction: "把雨夜老电车改写成三段电影分镜",
    });

    expect(prompt).toContain("AUTO STORYBOARD (10s total)");
    expect(prompt).toContain("非叙事性音乐：N/A");
    expect(prompt).toContain("truck left + pan right");
    expect(prompt).toContain("【核心创意】");
    expect(prompt).toContain("【画面过程】");
    expect(prompt).toContain("把雨夜老电车改写成三段电影分镜");
  });

  it("enforces continuous single-take framing and English non_diegetic_music constraint", () => {
    const prompt = buildH3DirectorPrompt({
      targetLang: "english",
      seconds: 8,
      pacing: "single_take",
      audioMode: "ambient_only",
      networkPolicyInstruction: "Network blocked.",
      currentPrompt: "A fox walks across a snowy wooden bridge at dawn.",
    });

    expect(prompt).toContain("SINGLE CONTINUOUS TAKE");
    expect(prompt).toContain('"non_diegetic_music": N/A');
    expect(prompt).toContain("[Core Concept]");
    expect(prompt).toContain(
      "A fox walks across a snowy wooden bridge at dawn.",
    );
  });

  it("embeds styleBlueprint and dialogue lip-sync guidance when adapting an H3 template", () => {
    const prompt = buildH3DirectorPrompt({
      targetLang: "chinese",
      seconds: 15,
      pacing: "fast_cuts",
      audioMode: "dialogue",
      networkPolicyInstruction: "Network allowed.",
      styleBlueprint: {
        title: "傍晚电车 · 杏橙手绘涂鸦变形",
        prompt: "【核心创意】15秒手绘涂鸦与实拍融合。",
      },
      instruction: "把主体换成上海外滩深夜咖啡馆",
    });

    expect(prompt).toContain("RHYTHMIC FAST CUTS");
    expect(prompt).toContain("SPOKEN DIALOGUE");
    expect(prompt).toContain("Style blueprint to adapt");
    expect(prompt).toContain("傍晚电车 · 杏橙手绘涂鸦变形");
    expect(prompt).toContain("把主体换成上海外滩深夜咖啡馆");
  });

  it("preserves multiline H3 structure and inner quotes when extracting video prompt", () => {
    const raw = [
      "```text",
      "【核心创意】10秒，16:9 横版赛博雨夜短片。",
      "【画面过程】0-5秒：全景，霓虹招牌亮起文字：“OCTOSPACE”。",
      "5-10秒：硬切特写，她说：“任务开始。”",
      "非叙事性音乐：N/A",
      "```",
    ].join("\n");

    expect(extractVideoScenePrompt(raw)).toBe(
      [
        "【核心创意】10秒，16:9 横版赛博雨夜短片。",
        "【画面过程】0-5秒：全景，霓虹招牌亮起文字：“OCTOSPACE”。",
        "5-10秒：硬切特写，她说：“任务开始。”",
        "非叙事性音乐：N/A",
      ].join("\n"),
    );
  });
});
