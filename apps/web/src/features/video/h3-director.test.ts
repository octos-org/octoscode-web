import { tram, fox, cafe, storyboard } from "../../test-fixtures/studio.ts";
import { describe, expect, it } from "vitest";
import { buildH3DirectorPrompt } from "./h3-director.ts";

describe("MiniMax-H3 video director prompt builder", () => {
  it("enforces Chinese timestamped storyboard & no-BGM line for ambient_only mode", () => {
    const prompt = buildH3DirectorPrompt(tram);

    expect(prompt).toContain("AUTO STORYBOARD (10s total)");
    expect(prompt).toContain("非叙事性音乐：N/A");
    expect(prompt).toContain("truck left + pan right");
    expect(prompt).toContain("【核心创意】");
    expect(prompt).toContain("【画面过程】");
    expect(prompt).toContain("把雨夜老电车改写成三段电影分镜");
  });

  it("enforces continuous single-take framing and English non_diegetic_music constraint", () => {
    const prompt = buildH3DirectorPrompt(fox);

    expect(prompt).toContain("SINGLE CONTINUOUS TAKE");
    expect(prompt).toContain('"non_diegetic_music": N/A');
    expect(prompt).toContain("[Core Concept]");
    expect(prompt).toContain(
      "A fox walks across a snowy wooden bridge at dawn.",
    );
  });

  it("embeds styleBlueprint and dialogue lip-sync guidance when adapting an H3 template", () => {
    const prompt = buildH3DirectorPrompt(cafe);

    expect(prompt).toContain("RHYTHMIC FAST CUTS");
    expect(prompt).toContain("SPOKEN DIALOGUE");
    expect(prompt).toContain("Style blueprint to adapt");
    expect(prompt).toContain(storyboard);
    expect(prompt).toContain("傍晚电车 · 杏橙手绘涂鸦变形");
    expect(prompt).toContain("把主体换成上海外滩深夜咖啡馆");
  });
});
