import { describe, expect, it } from "vitest";
import {
  forgetWorkspace,
  loadRecentWorkspaces,
  mergeRecentWorkspaces,
  rememberWorkspace,
  touchWorkspace,
} from "./workspace-recents.ts";

function memory() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("recent workspaces (N83)", () => {
  it("records a use in place, so the sidebar's fixed order holds", () => {
    const storage = memory();
    rememberWorkspace(storage, "s", "/a", 1);
    rememberWorkspace(storage, "s", "/b", 2);
    const touched = touchWorkspace(storage, "s", "/a", "coding", 9);
    expect(touched.map((workspace) => workspace.path)).toEqual(["/b", "/a"]);
    expect(loadRecentWorkspaces(storage, "s")[1]).toMatchObject({
      path: "/a",
      lastOpenedAt: 1,
      usedAt: 9,
      profileId: "coding",
    });
    expect(forgetWorkspace(storage, "s", "/b").map((w) => w.path)).toEqual([
      "/a",
    ]);
  });

  it("merges two lists by folder: earliest join, latest use", () => {
    const tab = [{ id: "/a", name: "a", path: "/a", lastOpenedAt: 5 }];
    const user = [
      { id: "/a", name: "a", path: "/a", lastOpenedAt: 2, usedAt: 3 },
      { id: "/c", name: "c", path: "/c", lastOpenedAt: 4 },
    ];
    expect(mergeRecentWorkspaces(user, tab)).toEqual([
      { id: "/c", name: "c", path: "/c", lastOpenedAt: 4 },
      { id: "/a", name: "a", path: "/a", lastOpenedAt: 2, usedAt: 5 },
    ]);
  });
});
