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
          workspace_root: "/Users/alice/notebook",
          profile_id: "local",
          message_count: 10,
          updated_at: "2026-12-29T05:51:12.466Z",
        },
        {
          workspace_root: "/Users/alice/notebook",
          profile_id: "local",
          message_count: 0,
          updated_at: "2026-12-29T06:00:00.000Z",
        },
        {
          workspace_root: "/Users/alice/home/notebook",
          profile_id: "local",
          message_count: 2,
          updated_at: "2026-12-28T08:33:56.498Z",
        },
        {
          workspace_root: "/Users/alice/empty-only",
          profile_id: "local",
          message_count: 0,
          updated_at: "2026-12-29T06:10:00.000Z",
        },
        {
          workspace_root: "/Users/alice/chat-dir",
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
        id: "/Users/alice/notebook",
        name: "notebook",
        path: "/Users/alice/notebook",
        lastOpenedAt: Date.parse("2026-12-29T05:51:12.466Z"),
        usedAt: Date.parse("2026-12-29T05:51:12.466Z"),
        profileId: "local",
      },
      {
        id: "/Users/alice/home/notebook",
        name: "notebook",
        path: "/Users/alice/home/notebook",
        lastOpenedAt: Date.parse("2026-12-28T08:33:56.498Z"),
        usedAt: Date.parse("2026-12-28T08:33:56.498Z"),
        profileId: "local",
      },
    ]);
  });

  it("merges discovered workspaces while preserving local order and backfilling missing profileId", () => {
    const existing: RecentWorkspace[] = [
      {
        id: "/Users/alice/notebook",
        name: "notebook",
        path: "/Users/alice/notebook",
        lastOpenedAt: 1_700_000_000_000,
        usedAt: 1_700_000_000_000,
      },
    ];
    const discovered = recentWorkspacesFromSessions([
      {
        workspace_root: "/Users/alice/notebook",
        profile_id: "local",
        message_count: 8,
        updated_at: "2026-12-29T05:51:12.466Z",
      },
      {
        workspace_root: "/Users/alice/home/notebook",
        profile_id: "local",
        message_count: 2,
        updated_at: "2026-12-28T08:33:56.498Z",
      },
    ]);

    const merged = mergeRecentWorkspaces(existing, discovered);
    expect(merged.map((w) => w.path)).toEqual([
      "/Users/alice/home/notebook",
      "/Users/alice/notebook",
    ]);
    expect(
      merged.find((w) => w.path === "/Users/alice/notebook")?.profileId,
    ).toBe("local");
  });
});
