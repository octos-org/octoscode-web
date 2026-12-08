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

export function pathMatchesRoot(workspaceRoot: string, root: string): boolean {
  const target = normalizePath(workspaceRoot);
  const base = normalizePath(root);
  return (
    Boolean(target && base) &&
    (target === base || target.startsWith(`${base}/`))
  );
}

export function pathMatchesWorkspaceId(
  workspacePath: string,
  workspaceId: string,
): boolean {
  const base = normalizePath(workspacePath).split("/").at(-1);
  return Boolean(base && workspaceId && base === workspaceId);
}

export function findWorkspaceForRoot(
  workspaceRoot: string | null | undefined,
  workspaces: Iterable<SharedWorkspace>,
): SharedWorkspace | undefined {
  if (!workspaceRoot) return undefined;
  for (const ws of workspaces) {
    if (pathMatchesRoot(workspaceRoot, ws.root)) return ws;
  }
  return undefined;
}

/** Shared workspaces by normalized root, for their seat and display name. */
export function sharedWorkspacesByRoot(
  workspaces: Iterable<SharedWorkspace>,
): ReadonlyMap<string, SharedWorkspace> {
  const byRoot = new Map<string, SharedWorkspace>();
  for (const ws of workspaces) byRoot.set(normalizePath(ws.root), ws);
  return byRoot;
}

/** A team workspace shows its name, never its server-side folder. */
export function sharedWorkspaceFor(
  byRoot: ReadonlyMap<string, SharedWorkspace>,
  path: string | null | undefined,
): SharedWorkspace | undefined {
  return path ? byRoot.get(normalizePath(path)) : undefined;
}

export interface RecentTarget {
  id: string;
  name: string;
  path: string;
}

export type ActiveRevocationEffect = "none" | "downgrade" | "revoke";

export interface RevocationResolution {
  removeRecents: readonly RecentTarget[];
  activeEffect: ActiveRevocationEffect;
  deferEvent: TeamGrantRevokedEvent | null;
}

export function resolveRevocationEvent({
  event,
  knownById,
  recentWorkspaces,
  openedSessionId,
  openedWorkspaceRoot,
  openedHasTeamSeat,
}: {
  event: TeamGrantRevokedEvent;
  knownById: ReadonlyMap<string, SharedWorkspace>;
  recentWorkspaces: readonly RecentTarget[];
  openedSessionId: string;
  openedWorkspaceRoot: string;
  openedHasTeamSeat: boolean;
}): RevocationResolution {
  const effectForMatch: ActiveRevocationEffect = !event.new_seat
    ? "revoke"
    : event.new_seat === "reviewer"
      ? "downgrade"
      : "none";

  // Untargeted revocation (e.g., member removed from team / account deleted)
  // applies to every team workspace.
  if (!event.workspace_id) {
    const removeRecents: RecentTarget[] = !event.new_seat
      ? [...knownById.values()].map((ws) => ({
          id: ws.id,
          name: ws.label,
          path: ws.root,
        }))
      : [];
    const activeMatched =
      Boolean(openedSessionId) &&
      (Boolean(findWorkspaceForRoot(openedWorkspaceRoot, knownById.values())) ||
        openedHasTeamSeat);
    return {
      removeRecents,
      activeEffect: activeMatched ? effectForMatch : "none",
      deferEvent: null,
    };
  }

  const targetId = event.workspace_id;
  const known = knownById.get(targetId);
  if (known) {
    const removeRecents: RecentTarget[] = [];
    if (!event.new_seat) {
      removeRecents.push({ id: known.id, name: known.label, path: known.root });
      for (const recent of recentWorkspaces) {
        if (
          pathMatchesRoot(recent.path, known.root) ||
          pathMatchesWorkspaceId(recent.path, targetId)
        ) {
          removeRecents.push(recent);
        }
      }
    }
    const activeMatched =
      Boolean(openedSessionId) &&
      pathMatchesRoot(openedWorkspaceRoot, known.root);
    return {
      removeRecents,
      activeEffect: activeMatched ? effectForMatch : "none",
      deferEvent: null,
    };
  }

  // Targeted workspace ID is not in our last-known directory yet.
  const removeRecents: RecentTarget[] = !event.new_seat
    ? recentWorkspaces.filter((recent) =>
        pathMatchesWorkspaceId(recent.path, targetId),
      )
    : [];
  if (
    Boolean(openedSessionId) &&
    pathMatchesWorkspaceId(openedWorkspaceRoot, targetId)
  ) {
    return {
      removeRecents,
      activeEffect: effectForMatch,
      deferEvent: null,
    };
  }

  // Never guess that an unrelated active session matches an unknown workspace_id;
  // defer reconciliation until the next authoritative workspace list resolves.
  return {
    removeRecents,
    activeEffect: "none",
    deferEvent: event,
  };
}

export interface ReconciledWorkspaces {
  nextKnownById: Map<string, SharedWorkspace>;
  activeByRoot: ReadonlyMap<string, SharedWorkspace>;
  removeRecents: readonly RecentTarget[];
  activeEffect: ActiveRevocationEffect | "restore_editor";
}

export function reconcileWorkspacesSnapshot({
  previousKnownById,
  workspaces,
  pendingEvents,
  recentWorkspaces,
  openedSessionId,
  openedWorkspaceRoot,
  openedHasTeamSeat,
  currentSeat,
}: {
  previousKnownById: ReadonlyMap<string, SharedWorkspace>;
  workspaces: readonly SharedWorkspace[];
  pendingEvents: readonly TeamGrantRevokedEvent[];
  recentWorkspaces: readonly RecentTarget[];
  openedSessionId: string;
  openedWorkspaceRoot: string;
  openedHasTeamSeat: boolean;
  currentSeat: SharedWorkspace["seat"] | undefined;
}): ReconciledWorkspaces {
  const nextKnownById = new Map<string, SharedWorkspace>();
  for (const ws of workspaces) nextKnownById.set(ws.id, ws);

  const removeRecents: RecentTarget[] = [];
  let activeEffect: ActiveRevocationEffect | "restore_editor" = "none";

  // Workspaces previously granted that disappeared from the authoritative list.
  for (const [id, prev] of previousKnownById) {
    if (!nextKnownById.has(id)) {
      removeRecents.push({ id: prev.id, name: prev.label, path: prev.root });
      if (
        Boolean(openedSessionId) &&
        pathMatchesRoot(openedWorkspaceRoot, prev.root)
      ) {
        activeEffect = "revoke";
      }
    }
  }

  // Reconcile any deferred targeted events against the authoritative list.
  const pendingRemovedIds = new Set<string>();
  for (const event of pendingEvents) {
    if (!event.workspace_id) continue;
    const matched = nextKnownById.get(event.workspace_id);
    if (!event.new_seat) {
      pendingRemovedIds.add(event.workspace_id);
      if (matched) {
        removeRecents.push({
          id: matched.id,
          name: matched.label,
          path: matched.root,
        });
      }
      for (const recent of recentWorkspaces) {
        if (pathMatchesWorkspaceId(recent.path, event.workspace_id)) {
          removeRecents.push(recent);
        }
      }
    }
    if (
      matched &&
      Boolean(openedSessionId) &&
      pathMatchesRoot(openedWorkspaceRoot, matched.root)
    ) {
      if (!event.new_seat) activeEffect = "revoke";
      else if (event.new_seat === "reviewer" && activeEffect !== "revoke") {
        activeEffect = "downgrade";
      }
    }
  }

  // Check active session directly against the authoritative workspace list.
  if (
    Boolean(openedSessionId) &&
    openedHasTeamSeat &&
    activeEffect !== "revoke"
  ) {
    const activeWs = findWorkspaceForRoot(openedWorkspaceRoot, workspaces);
    if (!activeWs) {
      if (pendingEvents.some((ev) => !ev.new_seat)) {
        activeEffect = "revoke";
        removeRecents.push({
          id: openedWorkspaceRoot,
          name: openedWorkspaceRoot.split("/").at(-1) ?? openedWorkspaceRoot,
          path: openedWorkspaceRoot,
        });
      }
    } else if (activeWs.seat === "reviewer" && currentSeat === "editor") {
      activeEffect = "downgrade";
    } else if (activeWs.seat === "editor" && currentSeat === "reviewer") {
      activeEffect = "restore_editor";
    }
  }

  const activeWorkspaces = workspaces.filter(
    (ws) => !pendingRemovedIds.has(ws.id),
  );
  return {
    nextKnownById,
    activeByRoot: sharedWorkspacesByRoot(activeWorkspaces),
    removeRecents,
    activeEffect,
  };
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
