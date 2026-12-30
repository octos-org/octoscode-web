import { describe, expect, it } from "vitest";
import {
  mergeRecentWorkspaces,
  recentWorkspacesFromSessions,
  type RecentWorkspace,
} from "./workspace-recents.ts";

describe("recentWorkspacesFromSessions", () => {
  it("groups non-empty sessions by workspace_root with newest timestamp and profile", () => {
    const discovered = recentWorkspacesFromSessions(
      [
        {
          workspace_root: "/Users/ychen/notebook",
          profile_id: "local",
          message_count: 10,
          updated_at: "2026-12-29T05:51:12.466Z",
        },
        {
          workspace_root: "/Users/ychen/notebook",
          profile_id: "local",
          message_count: 0,
          updated_at: "2026-12-29T06:00:00.000Z",
        },
        {
          workspace_root: "/Users/ychen/home/notebook",
          profile_id: "local",
          message_count: 2,
          updated_at: "2026-12-28T08:33:56.498Z",
        },
        {
          workspace_root: "/Users/ychen/empty-only",
          profile_id: "local",
          message_count: 0,
          updated_at: "2026-12-29T06:10:00.000Z",
        },
        {
          workspace_root: "/Users/ychen/chat-dir",
          profile_id: "local",
          message_count: 4,
          updated_at: "2026-12-29T06:05:00.000Z",
          work_mode: "chat",
        },
      ],
      { excludeChat: true, now: 1_700_000_000_000 },
    );

    expect(discovered).toEqual([
      {
        id: "/Users/ychen/notebook",
        name: "notebook",
        path: "/Users/ychen/notebook",
        lastOpenedAt: Date.parse("2026-12-29T05:51:12.466Z"),
        usedAt: Date.parse("2026-12-29T05:51:12.466Z"),
        profileId: "local",
      },
      {
        id: "/Users/ychen/home/notebook",
        name: "notebook",
        path: "/Users/ychen/home/notebook",
        lastOpenedAt: Date.parse("2026-12-28T08:33:56.498Z"),
        usedAt: Date.parse("2026-12-28T08:33:56.498Z"),
        profileId: "local",
      },
    ]);
  });

  it("merges discovered workspaces while preserving local order and backfilling missing profileId", () => {
    const existing: RecentWorkspace[] = [
      {
        id: "/Users/ychen/notebook",
        name: "notebook",
        path: "/Users/ychen/notebook",
        lastOpenedAt: 1_700_000_000_000,
        usedAt: 1_700_000_000_000,
      },
    ];
    const discovered = recentWorkspacesFromSessions([
      {
        workspace_root: "/Users/ychen/notebook",
        profile_id: "local",
        message_count: 8,
        updated_at: "2026-12-29T05:51:12.466Z",
      },
      {
        workspace_root: "/Users/ychen/home/notebook",
        profile_id: "local",
        message_count: 2,
        updated_at: "2026-12-28T08:33:56.498Z",
      },
    ]);

    const merged = mergeRecentWorkspaces(existing, discovered);
    expect(merged.map((w) => w.path)).toEqual([
      "/Users/ychen/home/notebook",
      "/Users/ychen/notebook",
    ]);
    expect(
      merged.find((w) => w.path === "/Users/ychen/notebook")?.profileId,
    ).toBe("local");
  });
});
