import { expect, it } from "vitest";
import { summarizeTurn } from "./turn-summary.ts";
import type { TimelineEntry } from "./entry-model.ts";

it("keeps written files distinct from files delivered in this turn", () => {
  const entries: TimelineEntry[] = [
    {
      id: "write",
      turnId: "t1",
      kind: "tool",
      title: "write_file",
      toolArguments: '{"path":"notes.txt"}',
      body: "",
      status: "complete",
    },
    {
      id: "reply",
      turnId: "t1",
      kind: "assistant",
      title: "Octos",
      media: ["report.md"],
      body: "",
      status: "complete",
    },
    {
      id: "prior",
      turnId: "t0",
      kind: "assistant",
      title: "Octos",
      media: ["earlier.csv"],
      body: "",
      status: "complete",
    },
  ];
  const summary = summarizeTurn(entries, "t1");
  expect(summary.changedFiles).toEqual(["notes.txt"]);
  expect(summary.outputFiles).toEqual(["report.md"]);
});
