import { describe, expect, it } from "vitest";

import { classifyArchetype } from "./live-stage.ts";
import { normalizeToolName, toolTitle } from "./tool-presentation.ts";
import { toolKind } from "./tool-kind.ts";

import {
  articleFetch,
  researchHits,
  stage,
  search,
  fetchPage,
  tool,
} from "../../test-fixtures/timeline.ts";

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
    [
      '{"finalize":{"cited_count":27,"sources":86},"status":"completed","worker_turns":[{"summary":"part',
      86,
      27,
      false,
    ],
    [
      '{"finalize":{"cited_count":4,"sources":11,"status":"ok","synthesis":{"references":[{"title":"first"}],"text":"partial…',
      11,
      4,
      true,
    ],
  ] as const)(
    "preserves collected and cited counts for truncated %s",
    (body, collected, cited, ended) => {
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
    const { entries, urls } = researchHits(86);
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
    const { entries, url } = articleFetch();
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
