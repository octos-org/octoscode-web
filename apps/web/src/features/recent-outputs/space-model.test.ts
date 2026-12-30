import { clip, episode } from "../../test-fixtures/studio.ts";
import * as workspaceFiles from "../../../../../test-fixtures/workspace.ts";
import { listWorkspaceTree } from "@octos-org/octospace-client/session-files";
import { loadRecentOutputsBatch } from "./recent-outputs-model.ts";
import { message, thread } from "../../../../../test-fixtures/hydrate.ts";
import { describe, expect, it } from "vitest";
import type { RecentOutputSession } from "./recent-outputs-model.ts";
import {
  fileDate,
  isVisibleEntry,
  mergeSpaceFiles,
  podcastSpaceFile,
  spaceTitle,
  videoSpaceFile,
  suggestedFile,
  workspaceFile,
} from "./space-model.ts";

const { entry, notebook, report, site, root, link } = workspaceFiles;
function listed(path: string, scope: Partial<RecentOutputSession> = {}) {
  const file = { ...entry(path), sizeBytes: 82, modifiedAt: 12 };
  return workspaceFile({ ...notebook, ...scope }, file);
}
describe("Space file identity", () => {
  it("groups editable publications with their print editions", () => {
    for (const ext of ["designcraft", "IDML", "pdf"]) {
      expect(listed(`printing/issue.${ext}`).group).toBe("document");
      expect(listed(`research/issue.${ext}`).group).toBe("research");
    }
  });

  it("matches an absolute delivery to its workspace file without merging another folder, profile or workspace", async () => {
    const path = report;
    const media = [root + "/" + path, root + "/.octos/tmp/draft.md"];
    const messages = [
      message(1, "assistant", "Done", { media, turn_id: "turn" }),
    ];
    const hydrateSession = async () => ({
      ...thread(notebook.sessionId),
      messages,
    });
    const { records } = await loadRecentOutputsBatch({ hydrateSession }, [
      notebook,
    ]);
    expect(records).toHaveLength(1);
    const workspace = [
      listed(path, { sessionId: "other" }),
      listed("research/two/report.md"),
      listed(path, { profileId: "second" }),
      listed(path, { workspaceRoot: "/other/notebook" }),
    ];
    const files = mergeSpaceFiles(records, workspace);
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
    const supporting = ["01_source.md", "snapshot.html", "_search_results.md"];
    const paths = [...supporting, "report.md"].map((name) =>
      listed("research/asml-supply-chain/" + name),
    );
    const files = mergeSpaceFiles([], [...paths, listed(site)]);
    expect(files.filter(suggestedFile).map((f) => f.group)).toEqual([
      "research",
      "site",
    ]);
    expect(files.filter((f) => f.support).map((f) => f.name)).toEqual(
      supporting,
    );
  });

  it("does not follow symlinks or descend into hidden and scratch folders", async () => {
    const entries = [
      link,
      ...[".octos", "tmp", ".git"].map((p) => entry(p, "dir")),
      entry(report),
    ];
    const page = await listWorkspaceTree(
      async () => ({ entries }),
      notebook.sessionId,
      { path: "" },
    );
    expect(page.entries).toHaveLength(entries.length);
    const { turnFiles, helpers, publications } = workspaceFiles;
    const visible = turnFiles.filter((path) =>
      isVisibleEntry(entry(path), root),
    );
    expect(visible).toEqual([...helpers, ...publications]);
    expect(page.entries.filter((f) => isVisibleEntry(f, root))).toEqual([
      entry(report),
    ]);
  });

  it("includes Podcast and Video Studio records in Suggested and Audio & video views", () => {
    const pod = podcastSpaceFile(episode, "local");
    const vid = videoSpaceFile(clip, "local");
    const merged = mergeSpaceFiles([], [pod, vid]);
    expect(merged).toHaveLength(2);
    expect(merged.map((f) => f.mediaHandle).sort()).toEqual(
      [episode.handle, clip.handle].sort(),
    );
    expect(merged.every((item) => item.group === "media")).toBe(true);
    expect(merged.every(suggestedFile)).toBe(true);
    expect(spaceTitle(pod)).toBe("Space Data Centers");
    expect(spaceTitle(vid)).toBe("雨夜京都古巷灯笼");
    expect(fileDate(vid)).toBe(1_760_000_100_000);
  });
});
