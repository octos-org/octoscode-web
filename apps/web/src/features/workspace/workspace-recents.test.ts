import {
  session,
  notebook,
  root as path,
} from "../../../../../test-fixtures/workspace.ts";
import { expect, it } from "vitest";
import {
  mergeRecentWorkspaces,
  recentWorkspacesFromSessions,
} from "./workspace-recents.ts";

it("groups by absolute path, ignores empty and chat sessions, and backfills the saved profile", () => {
  const other = "/home/notebook";
  const now = 1_700_000_000_000;
  const usedAt = notebook.updatedAt;
  const older = usedAt - 1000;
  const discovered = recentWorkspacesFromSessions(
    [
      session(path, usedAt, 10),
      session(path, usedAt + 1000, 0),
      session(other, older),
      session("/empty", usedAt + 2000, 0),
      { ...session("/chat", usedAt + 3000), work_mode: "chat" },
    ],
    { excludeChat: true, now },
  );

  const saved = {
    id: path,
    name: notebook.workspaceLabel,
    path,
    lastOpenedAt: now,
    usedAt: now,
  };
  const current = {
    ...saved,
    lastOpenedAt: usedAt,
    usedAt,
    profileId: "local",
  };
  expect(discovered).toEqual([
    current,
    { ...current, id: other, path: other, lastOpenedAt: older, usedAt: older },
  ]);
  const merged = mergeRecentWorkspaces([saved], discovered);
  expect(merged.map((w) => w.path)).toEqual([other, path]);
  expect(merged[1]?.profileId).toBe("local");
});
