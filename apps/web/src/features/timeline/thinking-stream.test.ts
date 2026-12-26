import { describe, expect, it } from "vitest";
import {
  extractThoughtMilestones,
  extractThoughtWhisperPair,
  formatCompactThoughtCount,
  formatThinkingDuration,
} from "./thinking-stream.ts";

describe("thinking-stream formatting & semantic extraction", () => {
  it("formats short and multi-minute durations cleanly", () => {
    expect(formatThinkingDuration(0)).toEqual({
      key: "{seconds} s",
      params: { seconds: 0 },
    });
    expect(formatThinkingDuration(42)).toEqual({
      key: "{seconds} s",
      params: { seconds: 42 },
    });
    expect(formatThinkingDuration(264)).toEqual({
      key: "{minutes}m {seconds}s",
      params: { minutes: 4, seconds: 24 },
    });
  });

  it("compacts large reasoning character and word counts", () => {
    expect(formatCompactThoughtCount(840)).toBe("840");
    expect(formatCompactThoughtCount(1000)).toBe("1K");
    expect(formatCompactThoughtCount(25103)).toBe("25.1K");
    expect(formatCompactThoughtCount(128400)).toBe("128K");
  });

  it("extracts previous and current thought whispers while ignoring code blocks", () => {
    const body = [
      "先核对 Carl Zeiss SMT 的交叉持股比例与独家光学供货协议。",
      "```json",
      '{"vendor": "zeiss", "share": 0.249}',
      "```",
      "接下来梳理 TRUMPF 激光源与 Cymer 光源的合同控制方式。",
      "最后评估单点依赖风险与替代周期",
    ].join("\n");

    const pair = extractThoughtWhisperPair(body);
    expect(pair.previous).toBe(
      "先核对 Carl Zeiss SMT 的交叉持股比例与独家光学供货协议。",
    );
    expect(pair.current).toBe(
      "接下来梳理 TRUMPF 激光源与 Cymer 光源的合同控制方式。",
    );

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
