import { describe, expect, it } from "vitest";
import type { TimelineEntry } from "./entry-model.ts";
import {
  buildTurnStageModel,
  classifyArchetype,
  extractThoughtWhisper,
} from "./live-stage.ts";
import { normalizeToolName, toolTitle } from "./tool-presentation.ts";
import { toolKind } from "./tool-kind.ts";

import { tool } from "../../test-fixtures/timeline.ts";

function stage(
  entries: TimelineEntry[],
  options: Partial<Parameters<typeof buildTurnStageModel>[0]> = {},
) {
  return buildTurnStageModel({
    entries,
    recovered: new Set(),
    turnEnded: false,
    hasAssistantProse: false,
    ...options,
  });
}

const search = "mcp__web-tools__web_search";
const fetchPage = "mcp__web-tools__web_fetch";

it("uses MCP tool names for titles, icons and archetypes", () => {
  expect(normalizeToolName(search)).toBe("web_search");
  expect(normalizeToolName("mcp__office__workflow_driver")).toBe(
    "workflow_driver",
  );
  expect(toolKind(fetchPage)).toBe("web");
  expect(toolKind("notebook_retrieve")).toBe("search");
  const query = "offshore trust tax";
  const workflow = "deep_research";
  expect(toolTitle(search, JSON.stringify({ query }))).toEqual({
    key: "Search the web for {target}",
    params: { target: query },
  });
  expect(toolTitle("workflow_run", JSON.stringify({ workflow }))).toEqual({
    key: "Run workflow {target}",
    params: { target: workflow },
  });
});

it.each([
  [search, "search"],
  [fetchPage, "read"],
  ["notebook_retrieve", "retrieve"],
  ["edit_file", "build"],
  ["exec_command", "build"],
  ["workflow_run", "orchestrate"],
] as const)("classifies %s as %s", (name, kind) => {
  expect(classifyArchetype(name)).toBe(kind);
});

describe("buildTurnStageModel", () => {
  it.each([
    {
      body: '{"finalize":{"cited_count":27,"sources":86},"status":"completed","worker_turns":[{"summary":"part',
      collected: 86,
      cited: 27,
      ended: false,
    },
    {
      body: '{"finalize":{"cited_count":4,"sources":11,"status":"ok","synthesis":{"references":[{"title":"first"}],"text":"partial…',
      collected: 11,
      cited: 4,
      ended: true,
    },
  ])(
    "preserves $collected collected and $cited cited when the log is truncated",
    ({ body, collected, cited, ended }) => {
      const report = tool("workflow_run", {}, { body });
      const model = stage([report], {
        turnEnded: ended,
        hasAssistantProse: ended,
      });
      expect(model.report).toEqual({ collected, cited });
      expect(model.webEntityCount).toBe(0);
    },
  );

  it("counts distinct results past the collapsed list and separates files from sources", () => {
    const urls = Array.from(
      { length: 86 },
      (_, i) => "https://example.org/forum?id=" + i,
    );
    const hits = [...urls, urls[0] + "&utm_source=search"].join("\n");
    const chunks = ["a", "b"]
      .map(
        (source, i) =>
          `[${i + 1}] Source: "paper.pdf" (source_id: ${source}, chunk_id: c${i + 1})\nText`,
      )
      .join("\n");
    const entries = [
      tool("web_search", {}, { body: hits }),
      tool("read_file", { path: "/repo/report.md" }),
      tool("edit_file", { path: "report.md" }),
      tool("notebook_retrieve", {}, { body: chunks }),
    ];
    const model = stage(entries, { workspaceRoot: "/repo" });
    expect(model).toMatchObject({
      webEntityCount: 86,
      sourceEntityCount: 2,
      fileEntityCount: 1,
    });
    expect(model.entities.map((e) => e.url)).toContain(urls.at(-1));
    expect(model.headline.params).toBeUndefined();
  });

  it("upgrades web hits during a fetch and aggregates notebook pages", () => {
    const url = "https://www.news.cn/fortune/20261223/article.html";
    const query = "北京税务 公告送达";
    const paper = `[1] Source: "tax-notice.pdf" (source_id: src_1, chunk_id: c1, p. 6, lines 1-1)
北京市税务部门在官网发布《税务事项通知书》，公告期30日。

[2] Source: "tax-notice.pdf" (source_id: src_1, chunk_id: c2, p. 18, lines 1-1)
公告期满即视为送达。`;
    const hits = `Results for: ${query}

1. 税务部门公告提醒办理离岸信托个税申报-新华网
   ${url}
   新华社北京12月23日电，北京市税务部门发布《税务事项通知书》。

2. Unsafe scheme should be ignored
   javascript:alert(1)
   ignored`;
    const running = { status: "running" as const, startedAtMs: 4000 };
    const entries = [
      tool("notebook_retrieve", { query: "公告送达" }, { body: paper }),
      tool(search, { query }, { body: hits }),
      tool(fetchPage, { url }, running),
    ];
    const model = stage(entries, { nowMs: 11_000 });
    expect(model).toMatchObject({
      isLive: true,
      runningCount: 1,
      sourceEntityCount: 1,
      webEntityCount: 1,
    });
    const entity = (kind: string) =>
      model.entities.find((e) => e.kind === kind);
    expect(entity("source")).toMatchObject({
      label: "tax-notice.pdf · p.6,18",
      state: "verified",
    });
    expect(entity("web")).toMatchObject({
      label: "news.cn",
      state: "reading",
      url,
    });
    // Unsafe javascript: links must never enter entities
    expect(model.entities.map((e) => e.url)).not.toContainEqual(
      expect.stringMatching(/^javascript:/),
    );
  });

  it("shows four recent steps while counting hidden files", () => {
    const entries = Array.from({ length: 7 }, (_, i) => {
      const path = "/repo/src/file_" + i + ".ts";
      const status = i >= 5 ? "running" : "complete";
      return tool(
        "read_file",
        { path },
        { id: "t" + i, status, body: "line 1\nline 2\nline 3" },
      );
    });
    const model = stage(entries, { nowMs: 10_000 });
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

  it("settles when assistant prose begins or the turn ends", () => {
    const result = { body: "Exit: 0\nall passed" };
    const entries = [tool("exec_command", { cmd: "cargo test" }, result)];
    const model = stage(entries, { hasAssistantProse: true });
    expect(stage(entries, { turnEnded: true }).isLive).toBe(false);
    expect(model.isLive).toBe(false);
    expect(model.visibleSteps[0]?.metric).toEqual({
      key: "Exit {code}",
      params: { code: 0 },
    });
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
