import { extractThoughtWhisper } from "./live-stage.ts";
import { describe, expect, it } from "vitest";
import {
  extractThoughtMilestones,
  extractThoughtWhisperPair,
  formatCompactThoughtCount,
  formatThinkingDuration,
} from "./thinking-stream.ts";

describe("thinking-stream formatting & semantic extraction", () => {
  it("formats short and multi-minute durations cleanly", () => {
    for (const seconds of [0, 42])
      expect(formatThinkingDuration(seconds)).toEqual({
        key: "{seconds} s",
        params: { seconds },
      });
    expect(formatThinkingDuration(264)).toEqual({
      key: "{minutes}m {seconds}s",
      params: { minutes: 4, seconds: 24 },
    });
  });

  it("compacts large reasoning character and word counts", () => {
    expect([840, 1000, 25103, 128400].map(formatCompactThoughtCount)).toEqual([
      "840",
      "1K",
      "25.1K",
      "128K",
    ]);
  });

  it("extracts previous and current thought whispers while ignoring code blocks", () => {
    const previous = "先核对 Carl Zeiss SMT 的交叉持股比例与独家光学供货协议。";
    const current = "接下来梳理 TRUMPF 激光源与 Cymer 光源的合同控制方式。";
    const code = '```json\n{"vendor":"zeiss","share":0.249}\n```';
    const body = [
      previous,
      code,
      current,
      "最后评估单点依赖风险与替代周期",
    ].join("\n");
    expect(extractThoughtWhisper(body)).toBe(current);
    expect(extractThoughtWhisperPair(body)).toMatchObject({
      previous,
      current,
    });
    // Long >240-char sentences must truncate cleanly at the end, never slice mid-word at the start.
    const longSentence =
      "OASP semantic KV cache organizes prefix memory by semantic boundaries, enabling partial reuse across tool turns, reasoning cuts, and multi-branch explorations without discarding valid prefixes whenever a small trailing edit happens in an agentic workflow.";
    const longPair = extractThoughtWhisperPair(longSentence);
    expect(longPair.current?.startsWith("OASP semantic KV cache")).toBe(true);
  });

  it("extracts bounded deduplicated semantic milestones across long thoughts", () => {
    const body = [
      "## 1. 股权与控制架构",
      "分析 ASML 对 Carl Zeiss SMT 的 24.9% 持股。",
      "## 2. 独家供货与合同绑定",
      "核对长期框架协议与联合研发资助条款。",
      "## 3. 关键瓶颈与单点依赖",
      "评估 EUV 光源与镜片产能约束。",
      "**4. 替代周期与战略风险**",
      "梳理德国、日本、美国二级供应商。",
      "## 5. 结论汇总与结构落笔",
      "准备按模块输出报告正文。",
    ].join("\n");

    const milestones = extractThoughtMilestones(body, 4);
    expect(milestones).toEqual([
      "2. 独家供货与合同绑定",
      "3. 关键瓶颈与单点依赖",
      "4. 替代周期与战略风险",
      "5. 结论汇总与结构落笔",
    ]);
  });
});
it("extracts headings and complete sentences without code or partial words", () => {
  const heading = "交叉比对 2018 个税法反避税条款";
  const paragraph =
    "Some earlier thought.\n\n### " + heading + "\n正在整理证据链";
  const complete =
    "Now comparing the 30-day delivery notice against statutory tax evasion thresholds.";
  const code = 'First we checked the PDF.\n```json\n{"a": 1}\n```\n';
  expect(extractThoughtWhisper("short")).toBeNull();
  expect(extractThoughtWhisper(paragraph)).toBe(heading);
  expect(extractThoughtWhisper(code + complete + " Partial tail without")).toBe(
    complete,
  );
});
