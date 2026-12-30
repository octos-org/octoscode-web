import { describe, expect, it } from "vitest";
import { CORE_UI_METHODS } from "@octos-org/octospace-client/protocol";
import {
  filterVisibleAttachments,
  isDeliverableArtifactPath,
  isInternalScratchPath,
  pickAutoPreviewDeliverable,
} from "./artifact-tools.ts";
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
        "/Users/alice/notebook/.octos/research-wf/dr-1/state.json",
        "/Users/alice/notebook",
      ),
    ).toBe(true);
    expect(isInternalScratchPath("./tmp/draft.md")).toBe(true);
    expect(isInternalScratchPath(".tmp/scratch.txt")).toBe(true);
    expect(isInternalScratchPath("pkg/__pycache__/a.pyc")).toBe(true);
    expect(
      isInternalScratchPath("/tmp/scratch.py", "/Users/alice/notebook"),
    ).toBe(true);
    expect(
      isInternalScratchPath("/private/tmp/scratch.py", "/Users/alice/notebook"),
    ).toBe(true);
  });

  it("keeps real user deliverables, including workspaces rooted under /tmp", () => {
    expect(
      isInternalScratchPath(
        "research/asml-supply-chain/report.md",
        "/Users/alice/notebook",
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

describe("isDeliverableArtifactPath", () => {
  it("excludes helper scripts and source files while keeping user-facing deliverables", () => {
    expect(isDeliverableArtifactPath("art.py", "/Users/alice/notebook")).toBe(
      false,
    );
    expect(isDeliverableArtifactPath("lib2.py", "/Users/alice/notebook")).toBe(
      false,
    );
    expect(isDeliverableArtifactPath("deck2.py", "/Users/alice/notebook")).toBe(
      false,
    );
    expect(isDeliverableArtifactPath("src/main.rs")).toBe(false);
    expect(isDeliverableArtifactPath("scripts/build.sh")).toBe(false);
    expect(isDeliverableArtifactPath(".octos/tmp/report.md")).toBe(false);

    expect(
      isDeliverableArtifactPath("deck.pptx", "/Users/alice/notebook"),
    ).toBe(true);
    expect(isDeliverableArtifactPath("research/report.md")).toBe(true);
    expect(isDeliverableArtifactPath("site/index.html")).toBe(true);
    expect(isDeliverableArtifactPath("summary.pdf")).toBe(true);
    expect(isDeliverableArtifactPath("charts/revenue.png")).toBe(true);
    expect(isDeliverableArtifactPath("data/model.xlsx")).toBe(true);
    expect(isDeliverableArtifactPath("audio/episode.mp3")).toBe(true);
    expect(isDeliverableArtifactPath("video/clip.mp4")).toBe(true);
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
      "/Users/alice/notebook",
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

describe("pickAutoPreviewDeliverable", () => {
  it("previews a delivered workflow report during its turn, leaving draft writes for completion", () => {
    const entries: TimelineEntry[] = [
      {
        id: "tool:write",
        turnId: "t1",
        kind: "tool",
        title: "write_file",
        status: "complete",
        body: "ok",
        artifactPath: "site/index.html",
      },
    ];
    expect(pickAutoPreviewDeliverable(entries, "t1", "", "running")).toBeNull();
    const delivered = foldNotification(entries, {
      jsonrpc: "2.0",
      method: CORE_UI_METHODS.FILE_ATTACHED,
      params: {
        turn_id: "t1",
        handle: "research/report.md",
        filename: "report.md",
      },
    });
    expect(pickAutoPreviewDeliverable(delivered, "t1", "", "running")).toBe(
      "research/report.md",
    );
    expect(
      pickAutoPreviewDeliverable(delivered, "t2", "", "running"),
    ).toBeNull();
    expect(pickAutoPreviewDeliverable(delivered, "t1")).toBe("site/index.html");
  });

  it("prefers HTML microsites over Markdown reports and ignores scratch/code/uploads", () => {
    const entries: TimelineEntry[] = [
      {
        id: "t1",
        turnId: "turn-1",
        kind: "tool",
        title: "write_file",
        status: "complete",
        body: "ok",
        artifactPath: ".octos/tmp/draft.md",
      },
      {
        id: "t2",
        turnId: "turn-1",
        kind: "tool",
        title: "write_file",
        status: "complete",
        body: "ok",
        artifactPath: "src/main.rs",
      },
      {
        id: "a1",
        turnId: "turn-1",
        kind: "assistant",
        title: "Assistant",
        status: "complete",
        body: "Built site.",
        media: [
          "up/abc123/input.pdf",
          "research/asml-supply-chain/report.md",
          "/Users/alice/notebook/site/index.html",
        ],
      },
    ];
    expect(
      pickAutoPreviewDeliverable(entries, "turn-1", "/Users/alice/notebook"),
    ).toBe("site/index.html");
  });

  it("picks Markdown reports for deep_research turns and returns null for code-only turns", () => {
    const reportTurn: TimelineEntry[] = [
      {
        id: "f1",
        turnId: "turn-2",
        kind: "system",
        title: "File attached",
        status: "info",
        body: "report.md",
        deliveredPath: "research/asml-supply-chain/report.md",
      },
    ];
    expect(
      pickAutoPreviewDeliverable(reportTurn, "turn-2", "/Users/alice/notebook"),
    ).toBe("research/asml-supply-chain/report.md");

    const codeTurn: TimelineEntry[] = [
      {
        id: "c1",
        turnId: "turn-3",
        kind: "tool",
        title: "write_file",
        status: "complete",
        body: "ok",
        artifactPath: "src/app.ts",
      },
    ];
    expect(
      pickAutoPreviewDeliverable(codeTurn, "turn-3", "/Users/alice/notebook"),
    ).toBeNull();
  });

  it("prefers PPTX deliverables over work/ QA contact-sheet PNGs and hides work/ QA images beside PPTX", () => {
    const pptxTurn: TimelineEntry[] = [
      {
        id: "a1",
        turnId: "turn-4",
        kind: "assistant",
        title: "Assistant",
        status: "complete",
        body: "Deck ready.",
        media: [
          "output/AI头部企业2027年股市深度研究.pptx",
          "work/final-sheet.png",
        ],
      },
    ];
    expect(
      pickAutoPreviewDeliverable(pptxTurn, "turn-4", "/Users/alice/notebook"),
    ).toBe("output/AI头部企业2027年股市深度研究.pptx");
    expect(
      filterVisibleAttachments([
        "output/AI头部企业2027年股市深度研究.pptx",
        "work/final-sheet.png",
      ]),
    ).toEqual(["output/AI头部企业2027年股市深度研究.pptx"]);
    expect(
      filterVisibleAttachments([
        "output/deck.pptx",
        "output/chart.png",
        "work/final-sheet.png",
      ]),
    ).toEqual(["output/deck.pptx", "output/chart.png"]);
    expect(filterVisibleAttachments(["work/final-sheet.png"])).toEqual([
      "work/final-sheet.png",
    ]);
  });
});
