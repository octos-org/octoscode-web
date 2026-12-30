import { expect, it } from "vitest";
import { CORE_UI_METHODS } from "@octos-org/octoscode-client/protocol";
import { row, turnEnd, write } from "../../test-fixtures/timeline.ts";
import {
  isInternalScratchPath as scratch,
  pickAutoPreviewDeliverable as preview,
} from "./artifact-tools.ts";
import { foldNotification } from "./model.ts";
import { summarizeTurn } from "./turn-summary.ts";

const root = "/work";
const report = "research/asml-supply-chain/report.md";
const site = "site/index.html";
const upload = "up/abc123/report.pdf";
const draft = ".octos/tmp/neways_section.md";
const patch = ".octos/tmp/patch_report.py";
const memory = ".octos/MEMORY.md";

it.each([
  draft,
  patch,
  memory,
  root + "/.octos/research-wf/dr-1/state.json",
  "./tmp/draft.md",
  ".tmp/scratch.txt",
  "pkg/__pycache__/a.pyc",
  "/tmp/scratch.py",
  "/private/tmp/scratch.py",
])("filters internal state and scratch files at %s", (path) => {
  expect(scratch(path, root)).toBe(true);
});

it("keeps deliverables even under a temporary workspace or its macOS alias", () => {
  const temp = "/tmp/live/workspace";
  expect(scratch(report, root)).toBe(false);
  expect(scratch(site)).toBe(false);
  expect(scratch(upload)).toBe(false);
  expect(scratch(temp + "/" + site, temp)).toBe(false);
  expect(scratch("/private" + temp + "/" + report, temp)).toBe(false);
  expect(scratch(temp + "/" + draft, temp)).toBe(true);
});

it("excludes internal writes from both change and output lists", () => {
  const entries = [
    write(draft),
    write(memory),
    write(report),
    turnEnd("t1", "completed"),
  ];
  const changes = new Map([
    [patch, "p1"],
    [report, "p2"],
  ]);
  const summary = summarizeTurn(entries, "t1", root, changes);
  expect(summary.changedFiles).toEqual([report]);
  expect(summary.outputFiles).toEqual([]);
});

it("attaches workflow outputs to the live assistant on turn completion", () => {
  const active = row("assistant", "Done.", { status: "running" });
  const entries = foldNotification([active], {
    jsonrpc: "2.0",
    method: CORE_UI_METHODS.TURN_COMPLETED,
    params: { turn_id: "t1", media: [report] },
  });
  expect(entries.find((e) => e.id === active.id)?.media).toEqual([report]);
});

it("can open a delivered report mid-turn but waits to preview draft writes", () => {
  const entries = [write(site)];
  expect(preview(entries, "t1", "", "running")).toBeNull();
  const delivered = foldNotification(entries, {
    jsonrpc: "2.0",
    method: CORE_UI_METHODS.FILE_ATTACHED,
    params: { turn_id: "t1", handle: report, filename: "report.md" },
  });
  expect(preview(delivered, "t1", "", "running")).toBe(report);
  expect(preview(delivered, "t2", "", "running")).toBeNull();
  expect(preview(delivered, "t1")).toBe(site);
});

it("ranks a site above a report and skips uploads, scratch writes and code", () => {
  const files = row("assistant", "Built site.", {
    media: [upload, report, root + "/" + site],
  });
  const attached = row("system", "report.md", {
    title: "File attached",
    status: "info",
    deliveredPath: report,
  });
  const ignored = [write(draft), write("src/main.rs")];
  expect(preview([...ignored, files], "t1", root)).toBe(site);
  expect(preview([attached], "t1", root)).toBe(report);
  expect(preview([write("src/app.ts")], "t1", root)).toBeNull();
  expect(
    preview([...ignored, { ...files, media: [upload] }], "t1", root),
  ).toBeNull();
});
