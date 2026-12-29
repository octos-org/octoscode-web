import { describe, expect, it } from "vitest";
import type { TimelineEntry } from "./entry-model.ts";
import {
  buildTurnStageModel,
  classifyArchetype,
  extractThoughtWhisper,
} from "./live-stage.ts";
import { normalizeToolName, toolTitle } from "./tool-presentation.ts";
import { toolKind } from "./tool-kind.ts";

function toolEntry(
  partial: Partial<TimelineEntry> & { id: string; title: string },
): TimelineEntry {
  return {
    kind: "tool",
    body: "",
    status: "complete",
    turnId: "trn_1",
    startedAtMs: 1_000,
    ...(partial.status === "running" ? {} : { endedAtMs: 3_000 }),
    ...partial,
  };
}

describe("MCP tool normalization and universal archetypes", () => {
  it("strips MCP prefixes for titles, icons, and archetypes", () => {
    expect(normalizeToolName("mcp__web-tools__web_search")).toBe("web_search");
    expect(normalizeToolName("mcp__office__workflow_driver")).toBe(
      "workflow_driver",
    );
    expect(toolKind("mcp__web-tools__web_fetch")).toBe("web");
    expect(toolKind("notebook_retrieve")).toBe("search");
    expect(
      toolTitle(
        "mcp__web-tools__web_search",
        JSON.stringify({ query: "offshore trust tax" }),
      ),
    ).toEqual({
      key: "Search the web for {target}",
      params: { target: "offshore trust tax" },
    });
    expect(
      toolTitle("workflow_run", JSON.stringify({ workflow: "deep_research" })),
    ).toEqual({
      key: "Run workflow {target}",
      params: { target: "deep_research" },
    });
    expect(classifyArchetype("mcp__web-tools__web_search")).toBe("search");
    expect(classifyArchetype("mcp__web-tools__web_fetch")).toBe("read");
    expect(classifyArchetype("notebook_retrieve")).toBe("retrieve");
    expect(classifyArchetype("edit_file")).toBe("build");
    expect(classifyArchetype("exec_command")).toBe("build");
    expect(classifyArchetype("workflow_run")).toBe("orchestrate");
  });
});

describe("buildTurnStageModel", () => {
  it("keeps the workflow counts distinct from links even when the worker log is truncated", () => {
    const model = buildTurnStageModel({
      entries: [
        toolEntry({
          id: "report",
          title: "workflow_run",
          body: '{"finalize":{"cited_count":27,"sources":86},"status":"completed","worker_turns":[{"summary":"part',
        }),
      ],
      recovered: new Set(),
      turnEnded: false,
      hasAssistantProse: false,
    });
    expect(model.report).toEqual({ collected: 86, cited: 27 });
    expect(model.webEntityCount).toBe(0);
  });

  it("reads the collected and cited totals when the report exceeds the preview", () => {
    const model = buildTurnStageModel({
      entries: [
        toolEntry({
          id: "long-report",
          title: "workflow_run",
          body: '{"finalize":{"cited_count":4,"sources":11,"status":"ok","synthesis":{"references":[{"title":"first"}],"text":"partial…',
        }),
      ],
      recovered: new Set(),
      turnEnded: true,
      hasAssistantProse: true,
    });
    expect(model.report).toEqual({ collected: 11, cited: 4 });
  });

  it("keeps every distinct result past the collapsed list and separates files from sources", () => {
    const urls = Array.from(
      { length: 86 },
      (_, i) => `https://example.org/forum?id=${i}`,
    );
    const entries = [
      toolEntry({
        id: "web",
        title: "web_search",
        body: [...urls, urls[0] + "&utm_source=search"].join("\n"),
      }),
      toolEntry({
        id: "read",
        title: "read_file",
        toolArguments: JSON.stringify({ path: "/repo/report.md" }),
      }),
      toolEntry({
        id: "write",
        title: "edit_file",
        toolArguments: JSON.stringify({ path: "report.md" }),
      }),
      toolEntry({
        id: "notebook",
        title: "notebook_retrieve",
        body: '[1] Source: "paper.pdf" (source_id: a, chunk_id: c1)\nFirst\n[2] Source: "paper.pdf" (source_id: b, chunk_id: c2)\nSecond',
      }),
    ];
    const model = buildTurnStageModel({
      entries,
      recovered: new Set(),
      turnEnded: false,
      hasAssistantProse: false,
      workspaceRoot: "/repo",
    });
    expect(model.webEntityCount).toBe(86);
    expect(model.sourceEntityCount).toBe(2);
    expect(model.fileEntityCount).toBe(1);
    expect(model.entities.some((entity) => entity.url === urls.at(-1))).toBe(
      true,
    );
    expect(model.headline.params).toBeUndefined();
  });

  it("extracts web search hits, upgrades fetched URLs to verified, and aggregates notebook pages", () => {
    const entries: TimelineEntry[] = [
      toolEntry({
        id: "t1",
        title: "notebook_retrieve",
        toolArguments: JSON.stringify({ query: "公告送达" }),
        body: [
          '[1] Source: "tax-notice.pdf" (source_id: src_1, chunk_id: c1, p. 6, lines 1-1)',
          "北京市税务部门在官网发布《税务事项通知书》，公告期30日。",
          "",
          '[2] Source: "tax-notice.pdf" (source_id: src_1, chunk_id: c2, p. 18, lines 1-1)',
          "公告期满即视为送达。",
        ].join("\n"),
      }),
      toolEntry({
        id: "t2",
        title: "mcp__web-tools__web_search",
        toolArguments: JSON.stringify({ query: "北京税务 公告送达" }),
        body: [
          "Results for: 北京税务 公告送达",
          "",
          "1. 税务部门公告提醒办理离岸信托个税申报-新华网",
          "   https://www.news.cn/fortune/20261223/article.html",
          "   新华社北京12月23日电，北京市税务部门发布《税务事项通知书》。",
          "",
          "2. Unsafe scheme should be ignored",
          "   javascript:alert(1)",
          "   ignored",
        ].join("\n"),
      }),
      toolEntry({
        id: "t3",
        title: "mcp__web-tools__web_fetch",
        status: "running",
        toolArguments: JSON.stringify({
          url: "https://www.news.cn/fortune/20261223/article.html",
        }),
        startedAtMs: 4_000,
      }),
    ];

    const model = buildTurnStageModel({
      entries,
      recovered: new Set(),
      turnEnded: false,
      hasAssistantProse: false,
      nowMs: 11_000,
    });

    expect(model.isLive).toBe(true);
    expect(model.runningCount).toBe(1);
    expect(model.sourceEntityCount).toBe(1);
    expect(model.webEntityCount).toBe(1);

    const pdf = model.entities.find((e) => e.kind === "source");
    expect(pdf?.label).toBe("tax-notice.pdf · p.6,18");
    expect(pdf?.state).toBe("verified");

    const news = model.entities.find((e) => e.kind === "web");
    expect(news?.label).toBe("news.cn");
    expect(news?.state).toBe("reading");
    expect(news?.url).toBe("https://www.news.cn/fortune/20261223/article.html");

    // Unsafe javascript: links must never enter entities
    expect(model.entities.some((e) => e.url?.startsWith("javascript:"))).toBe(
      false,
    );
  });

  it("bounds visible steps to a rolling window of 4 and tracks older count", () => {
    const entries: TimelineEntry[] = Array.from({ length: 7 }, (_, i) =>
      toolEntry({
        id: `t${i}`,
        title: "read_file",
        status: i >= 5 ? "running" : "complete",
        toolArguments: JSON.stringify({ path: `/repo/src/file_${i}.ts` }),
        body: "line 1\nline 2\nline 3",
      }),
    );

    const model = buildTurnStageModel({
      entries,
      recovered: new Set(),
      turnEnded: false,
      hasAssistantProse: false,
      nowMs: 10_000,
    });

    expect(model.visibleSteps).toHaveLength(4);
    expect(model.hiddenOlderCount).toBe(3);
    // Both running steps must remain visible at the bottom of the rolling rail.
    expect(model.visibleSteps.slice(-2).map((s) => s.id)).toEqual(["t5", "t6"]);
    expect(model.fileEntityCount).toBe(7);
    expect(model.headline).toEqual({
      key: "Reading {count} sources in parallel",
      params: { count: 2 },
    });
  });

  it("auto-settles when assistant prose begins or turn ends", () => {
    const entries: TimelineEntry[] = [
      toolEntry({
        id: "t1",
        title: "exec_command",
        toolArguments: JSON.stringify({ cmd: "cargo test" }),
        body: "Exit: 0\nall passed",
      }),
    ];

    const settledByProse = buildTurnStageModel({
      entries,
      recovered: new Set(),
      turnEnded: false,
      hasAssistantProse: true,
    });
    expect(settledByProse.isLive).toBe(false);
    expect(settledByProse.visibleSteps[0]?.metric).toEqual({
      key: "Exit {code}",
      params: { code: 0 },
    });
  });
});

describe("extractThoughtWhisper", () => {
  it("extracts headings or completed sentences without code blocks or mid-word fragments", () => {
    expect(extractThoughtWhisper("short")).toBeNull();
    expect(
      extractThoughtWhisper(
        "Some earlier thought.\n\n### 交叉比对 2018 个税法反避税条款\n正在整理证据链",
      ),
    ).toBe("交叉比对 2018 个税法反避税条款");
    expect(
      extractThoughtWhisper(
        'First we checked the PDF.\n```json\n{"a": 1}\n```\nNow comparing the 30-day delivery notice against statutory tax evasion thresholds. Partial tail without',
      ),
    ).toBe(
      "Now comparing the 30-day delivery notice against statutory tax evasion thresholds.",
    );
  });
});
