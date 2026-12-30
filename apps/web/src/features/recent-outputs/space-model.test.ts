import { describe, expect, it } from "vitest";
import type {
  RecentOutputRecord,
  RecentOutputSession,
} from "./recent-outputs-model.ts";
import {
  fileDate,
  isVisibleEntry,
  mergeSpaceFiles,
  suggestedFile,
  workspaceFile,
} from "./space-model.ts";

const notebook: RecentOutputSession = {
  sessionId: "research",
  profileId: "primary",
  workspaceRoot: "/work/notebook",
  workspaceLabel: "notebook",
  title: null,
  workMode: "code",
  updatedAt: 11,
};

function listed(path: string, scope: Partial<RecentOutputSession> = {}) {
  return workspaceFile(
    { ...notebook, ...scope },
    {
      path,
      name: path.split("/").at(-1)!,
      kind: "file",
      sizeBytes: 82,
      modifiedAt: 12,
    },
  );
}

describe("Space file identity", () => {
  it("groups editable publications with their print editions", () => {
    for (const ext of ["designcraft", "IDML", "pdf"]) {
      expect(listed(`printing/issue.${ext}`).group).toBe("document");
      expect(listed(`research/issue.${ext}`).group).toBe("research");
    }
  });

  it("matches an absolute delivery to its workspace file without merging another folder, profile or workspace", () => {
    const path = "research/one/report.md";
    const delivered: RecentOutputRecord = {
      ...notebook,
      id: "reply",
      name: "report.md",
      kind: "markdown",
      reference: notebook.workspaceRoot + "/" + path,
      deliveredAtMs: 10,
      turnId: "turn",
    };
    const files = mergeSpaceFiles(
      [delivered],
      [
        listed(path, { sessionId: "other" }),
        listed("research/two/report.md"),
        listed(path, { profileId: "second" }),
        listed(path, { workspaceRoot: "/other/notebook" }),
      ],
    );
    expect(files).toHaveLength(4);
    expect(files.filter((f) => f.origin === "delivery")).toMatchObject([
      {
        path,
        sessionId: "research",
        turnId: "turn",
        sizeBytes: 82,
        modifiedAt: 12,
      },
    ]);
  });

  it("keeps the latest source and date for a file delivered twice without a workspace listing", () => {
    const first = {
      ...listed("deck.pptx"),
      id: "a",
      deliveredAtMs: 3,
      sessionId: "first",
    };
    const last = { ...first, id: "b", deliveredAtMs: 9, sessionId: "last" };
    for (const order of [
      [first, last],
      [last, first],
    ]) {
      const files = mergeSpaceFiles(order, []);
      expect(files).toMatchObject([
        { id: "b", sessionId: "last", group: "slides" },
      ]);
      expect(fileDate(files[0]!)).toBe(9);
    }
  });

  it("keeps the source collection accessible while recommending the report and website", () => {
    const files = mergeSpaceFiles(
      [],
      [
        listed("research/one/01_source.md"),
        listed("research/one/report.md"),
        listed("research/one/snapshot.html"),
        listed("site/one/index.html"),
        listed("research/one/_search_results.md"),
      ],
    );
    expect(files.filter(suggestedFile).map((f) => f.group)).toEqual([
      "research",
      "site",
    ]);
    expect(files.filter((f) => f.support).map((f) => f.name)).toEqual([
      "01_source.md",
      "snapshot.html",
      "_search_results.md",
    ]);
  });

  it("does not follow symlinks or descend into hidden and scratch folders", () => {
    const link = {
      kind: "file" as const,
      path: "link",
      name: "link",
      symlink: true as const,
    };
    expect(isVisibleEntry(link, notebook.workspaceRoot)).toBe(false);
    for (const name of [".octos", "tmp", ".git"]) {
      expect(
        isVisibleEntry(
          { kind: "dir", path: name, name },
          notebook.workspaceRoot,
        ),
      ).toBe(false);
    }
  });
});
