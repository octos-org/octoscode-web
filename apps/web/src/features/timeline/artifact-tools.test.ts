import { describe, expect, it } from "vitest";
import { CORE_UI_METHODS } from "@octos-org/octoscode-client/protocol";
import { isInternalScratchPath } from "./artifact-tools.ts";
import type { TimelineEntry } from "./entry-model.ts";
import { foldNotification } from "./model.ts";
import { summarizeTurn } from "./turn-summary.ts";

describe("isInternalScratchPath", () => {
  it("filters internal .octos state, scratch, tmp and pycache paths", () => {
    expect(isInternalScratchPath(".octos/tmp/neways_section.md")).toBe(true);
    expect(isInternalScratchPath(".octos/tmp/patch_report.py")).toBe(true);
    expect(isInternalScratchPath(".octos/MEMORY.md")).toBe(true);
    expect(
      isInternalScratchPath(
        "/Users/ychen/notebook/.octos/research-wf/dr-1/state.json",
        "/Users/ychen/notebook",
      ),
    ).toBe(true);
    expect(isInternalScratchPath("./tmp/draft.md")).toBe(true);
    expect(isInternalScratchPath(".tmp/scratch.txt")).toBe(true);
    expect(isInternalScratchPath("pkg/__pycache__/a.pyc")).toBe(true);
    expect(
      isInternalScratchPath("/tmp/scratch.py", "/Users/ychen/notebook"),
    ).toBe(true);
    expect(
      isInternalScratchPath("/private/tmp/scratch.py", "/Users/ychen/notebook"),
    ).toBe(true);
  });

  it("keeps real user deliverables, including workspaces rooted under /tmp", () => {
    expect(
      isInternalScratchPath(
        "research/asml-supply-chain/report.md",
        "/Users/ychen/notebook",
      ),
    ).toBe(false);
    expect(isInternalScratchPath("site/index.html")).toBe(false);
    expect(isInternalScratchPath("up/abc123/report.pdf")).toBe(false);
    expect(
      isInternalScratchPath(
        "/tmp/octos-notebook-live-demo/workspace/site/index.html",
        "/tmp/octos-notebook-live-demo/workspace",
      ),
    ).toBe(false);
    expect(
      isInternalScratchPath(
        "/private/tmp/octos-notebook-live-demo/workspace/research/report.md",
        "/tmp/octos-notebook-live-demo/workspace",
      ),
    ).toBe(false);
    expect(
      isInternalScratchPath(
        "/tmp/octos-notebook-live-demo/workspace/.octos/tmp/neways_section.md",
        "/tmp/octos-notebook-live-demo/workspace",
      ),
    ).toBe(true);
  });
});

describe("summarizeTurn scratch filtering", () => {
  it("omits internal .octos scratch writes from changedFiles and outputFiles", () => {
    const entries: TimelineEntry[] = [
      {
        id: "t1",
        turnId: "turn-1",
        kind: "tool",
        title: "write_file",
        status: "complete",
        body: "ok",
        artifactPath: ".octos/tmp/neways_section.md",
      },
      {
        id: "t2",
        turnId: "turn-1",
        kind: "tool",
        title: "write_file",
        status: "complete",
        body: "ok",
        artifactPath: ".octos/MEMORY.md",
      },
      {
        id: "t3",
        turnId: "turn-1",
        kind: "tool",
        title: "write_file",
        status: "complete",
        body: "ok",
        artifactPath: "research/asml-supply-chain/report.md",
      },
      {
        id: "terminal:turn-1",
        turnId: "turn-1",
        kind: "system",
        title: "Turn complete",
        status: "complete",
        body: "",
        latestTurnOutcome: "completed",
      },
    ];
    const changes = new Map<string, string | null>([
      [".octos/tmp/patch_report.py", "p1"],
      ["research/asml-supply-chain/report.md", "p2"],
    ]);
    const summary = summarizeTurn(
      entries,
      "turn-1",
      "/Users/ychen/notebook",
      changes,
    );
    expect(summary.changedFiles).toEqual([
      "research/asml-supply-chain/report.md",
    ]);
    expect(summary.outputFiles).toEqual([]);
  });
});

describe("TURN_COMPLETED media attachment", () => {
  it("attaches workflow deliverables to the live assistant entry on turn/completed", () => {
    const base: TimelineEntry[] = [
      {
        id: "assistant:turn-1",
        turnId: "turn-1",
        kind: "assistant",
        title: "Assistant",
        status: "running",
        body: "Done.",
      },
    ];
    const next = foldNotification(base, {
      jsonrpc: "2.0",
      method: CORE_UI_METHODS.TURN_COMPLETED,
      params: {
        turn_id: "turn-1",
        media: ["research/asml-supply-chain/report.md"],
      },
    });
    const assistant = next.find((e) => e.id === "assistant:turn-1");
    expect(assistant?.media).toEqual(["research/asml-supply-chain/report.md"]);
  });
});
