import { useEffect, useRef, useState } from "react";
import type { RpcNotification } from "@octos-org/octoscode-client/protocol";
import {
  TEAM_GRANT_REVOKED,
  parseTeamGrantRevoked,
  type SharedWorkspace,
  type TeamCommands,
  type TeamGrantRevokedEvent,
} from "@octos-org/octoscode-client/team";

export interface SharedWorkspaceSelection {
  workspaceId?: string;
  report?: string;
}

export function sharedWorkspaceLink(): SharedWorkspaceSelection | null {
  const params = new URLSearchParams(window.location.search);
  const workspaceId = params.get("teamWorkspace");
  if (!workspaceId) return null;
  const report = params.get("report");
  return { workspaceId, ...(report ? { report } : {}) };
}

export type WorkspaceList =
  | { status: "loading" | "error" }
  | { status: "ready"; workspaces: SharedWorkspace[] };

const loading: WorkspaceList = { status: "loading" };

function normalizePath(path: string): string {
  return path.replace(/\/+$/, "");
}

export function sharedWorkspaceSeatMap(
  list: WorkspaceList,
): ReadonlyMap<string, SharedWorkspace["seat"]> {
  const seats = new Map<string, SharedWorkspace["seat"]>();
  if (list.status !== "ready") return seats;
  for (const ws of list.workspaces) seats.set(normalizePath(ws.root), ws.seat);
  return seats;
}

export function workspaceMatchesRevocation(
  workspaceRoot: string | null | undefined,
  workspaces: readonly SharedWorkspace[],
  event: TeamGrantRevokedEvent,
): boolean {
  if (!workspaceRoot) return false;
  const target = normalizePath(workspaceRoot);
  if (!event.workspace_id) {
    return workspaces.some((ws) => normalizePath(ws.root) === target);
  }
  const matched = workspaces.find((ws) => ws.id === event.workspace_id);
  if (!matched) return false;
  const root = normalizePath(matched.root);
  return target === root || target.startsWith(`${root}/`);
}

export function useTeamGrantRevocations(
  client: {
    subscribeNotifications(fn: (event: RpcNotification) => void): () => void;
  } | null,
  onRevoked: (event: TeamGrantRevokedEvent) => void,
): void {
  const callbackRef = useRef(onRevoked);
  callbackRef.current = onRevoked;
  useEffect(() => {
    if (!client) return;
    return client.subscribeNotifications((notification) => {
      if (notification.method !== TEAM_GRANT_REVOKED) return;
      const parsed = parseTeamGrantRevoked(notification.params);
      if (parsed) callbackRef.current(parsed);
    });
  }, [client]);
}

export function useSharedWorkspaces(
  commands: TeamCommands | null,
  revision: number,
): WorkspaceList {
  const [state, setState] = useState<{
    commands: TeamCommands;
    revision: number;
    result: WorkspaceList;
  }>();
  useEffect(() => {
    if (!commands) return;
    let active = true;
    void commands.listWorkspaces().then(
      (workspaces) => {
        if (active)
          setState({
            commands,
            revision,
            result: { status: "ready", workspaces },
          });
      },
      () => {
        if (active)
          setState({ commands, revision, result: { status: "error" } });
      },
    );
    return () => {
      active = false;
    };
  }, [commands, revision]);
  return state?.commands === commands && state.revision === revision
    ? state.result
    : loading;
}
