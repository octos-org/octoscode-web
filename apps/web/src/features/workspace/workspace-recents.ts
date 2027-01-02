import { isRecord } from "../../shared/guards.ts";
import { recentsStorageKey as storageKey } from "./workspace-recents-scope.ts";

export {
  accountRecentsNamespace,
  clearRecentWorkspaces,
} from "./workspace-recents-scope.ts";

export interface RecentWorkspace {
  id: string;
  name: string;
  path: string;
  /** When it joined the list; the sidebar keeps this order. */
  lastOpenedAt: number;
  /** N83: when a session there was last opened, if since then. */
  usedAt?: number;
  /** The profile that session ran under, so a fresh tab can list there. */
  profileId?: string;
}

const MAX_WORKSPACES = 20;

/**
 * Browser recents are a workspace navigation cache (this tab's, or once the
 * server names the user, that user's on this server; N83), never a session
 * catalog. In particular, do not persist session ids, titles, prompts, or
 * protocol projections here: only Core can say which sessions are valid for
 * the current authenticated principal. A profile id is kept only so a fresh
 * tab can ask Core for those sessions.
 */
export function loadRecentWorkspaces(
  storage: Pick<Storage, "getItem">,
  endpoint: string,
): RecentWorkspace[] {
  try {
    const raw = storage.getItem(storageKey(endpoint));
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value
      .map(parseWorkspace)
      .filter((workspace): workspace is RecentWorkspace => workspace !== null)
      .sort((left, right) => right.lastOpenedAt - left.lastOpenedAt)
      .slice(0, MAX_WORKSPACES);
  } catch {
    return [];
  }
}

export function rememberWorkspace(
  storage: Pick<Storage, "getItem" | "setItem">,
  endpoint: string,
  path: string,
  now = Date.now(),
): RecentWorkspace[] {
  const canonicalPath = path.trim();
  if (!canonicalPath) return loadRecentWorkspaces(storage, endpoint);
  const current = loadRecentWorkspaces(storage, endpoint);
  const workspace: RecentWorkspace = {
    id: canonicalPath,
    name: workspaceName(canonicalPath),
    path: canonicalPath,
    lastOpenedAt: now,
    usedAt: now,
  };
  return save(
    storage,
    endpoint,
    [
      workspace,
      ...current.filter((candidate) => candidate.path !== canonicalPath),
    ].slice(0, MAX_WORKSPACES),
  );
}

/**
 * N83: a session in `path` was opened. Known workspaces keep their place (the
 * sidebar's fixed order) and only record the time; new ones join at the top.
 */
export function touchWorkspace(
  storage: Pick<Storage, "getItem" | "setItem">,
  endpoint: string,
  path: string,
  profileId: string,
  now = Date.now(),
): RecentWorkspace[] {
  const canonicalPath = path.trim();
  let current = loadRecentWorkspaces(storage, endpoint);
  if (!current.some((workspace) => workspace.path === canonicalPath))
    current = rememberWorkspace(storage, endpoint, canonicalPath, now);
  return save(
    storage,
    endpoint,
    current.map((workspace) =>
      workspace.path === canonicalPath
        ? {
            ...workspace,
            usedAt: now,
            ...(profileId.trim() ? { profileId: profileId.trim() } : {}),
          }
        : workspace,
    ),
  );
}

/** N83: drops the folder from this list only; its sessions stay on the server. */
export function forgetWorkspace(
  storage: Pick<Storage, "getItem" | "setItem">,
  endpoint: string,
  path: string,
): RecentWorkspace[] {
  return save(
    storage,
    endpoint,
    loadRecentWorkspaces(storage, endpoint).filter(
      (workspace) => workspace.path !== path,
    ),
  );
}

/**
 * N83: one list from two, each folder once: the earliest join (the sidebar's
 * order) and the latest use. Over the cap, the least recently used go.
 */
export function mergeRecentWorkspaces(
  first: readonly RecentWorkspace[],
  second: readonly RecentWorkspace[],
): RecentWorkspace[] {
  const merged = new Map(first.map((workspace) => [workspace.path, workspace]));
  for (const workspace of second) {
    const known = merged.get(workspace.path);
    merged.set(
      workspace.path,
      known
        ? {
            ...workspace,
            ...known,
            lastOpenedAt: Math.min(known.lastOpenedAt, workspace.lastOpenedAt),
            usedAt: Math.max(lastUse(known), lastUse(workspace)),
          }
        : workspace,
    );
  }
  return [...merged.values()]
    .sort((left, right) => lastUse(right) - lastUse(left))
    .slice(0, MAX_WORKSPACES)
    .sort((left, right) => right.lastOpenedAt - left.lastOpenedAt);
}

export interface ServerSessionWorkspaceSource {
  readonly workspace_root?: string | undefined;
  readonly profile_id?: string | undefined;
  readonly message_count: number;
  readonly updated_at?: string | undefined;
  readonly work_mode?: string | undefined;
}

/**
 * Derive recent workspaces from a slim Octos 3.0 server's unscoped
 * `session/list` response so fresh browsers, restarts, and new origins show
 * existing conversations without requiring the user to re-pick every folder.
 */
export function recentWorkspacesFromSessions(
  entries: readonly ServerSessionWorkspaceSource[],
  options: { readonly excludeChat?: boolean; readonly now?: number } = {},
): RecentWorkspace[] {
  const fallbackNow = options.now ?? Date.now();
  const byPath = new Map<
    string,
    { path: string; updatedAt: number; profileId?: string }
  >();
  for (const entry of entries) {
    if (entry.message_count === 0) continue;
    if (options.excludeChat && entry.work_mode === "chat") continue;
    const path = entry.workspace_root?.trim();
    if (!path) continue;
    const parsed = entry.updated_at ? Date.parse(entry.updated_at) : NaN;
    const updatedAt = Number.isFinite(parsed) ? parsed : fallbackNow;
    const profileId = entry.profile_id?.trim() || undefined;
    const existing = byPath.get(path);
    if (!existing) {
      byPath.set(path, {
        path,
        updatedAt,
        ...(profileId ? { profileId } : {}),
      });
    } else if (updatedAt > existing.updatedAt) {
      byPath.set(path, {
        path,
        updatedAt,
        ...(profileId || existing.profileId
          ? { profileId: profileId ?? existing.profileId }
          : {}),
      });
    } else if (!existing.profileId && profileId) {
      byPath.set(path, { ...existing, profileId });
    }
  }
  return [...byPath.values()]
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .slice(0, MAX_WORKSPACES)
    .map(({ path, updatedAt, profileId }) => ({
      id: path,
      name: workspaceName(path),
      path,
      lastOpenedAt: updatedAt,
      usedAt: updatedAt,
      ...(profileId ? { profileId } : {}),
    }));
}

function lastUse(workspace: RecentWorkspace): number {
  return workspace.usedAt ?? workspace.lastOpenedAt;
}

/** Saves the list as given; the stored order is the caller's. */
export function saveRecentWorkspaces(
  storage: Pick<Storage, "setItem">,
  endpoint: string,
  workspaces: readonly RecentWorkspace[],
): RecentWorkspace[] {
  return save(storage, endpoint, workspaces.slice(0, MAX_WORKSPACES));
}

function save(
  storage: Pick<Storage, "setItem">,
  endpoint: string,
  workspaces: RecentWorkspace[],
): RecentWorkspace[] {
  try {
    storage.setItem(storageKey(endpoint), JSON.stringify(workspaces));
  } catch {
    // Workspace navigation remains usable when this browser cannot save recents.
  }
  return workspaces;
}

export function workspaceName(path: string): string {
  const normalized = path.replace(/[\\/]+$/, "");
  const name = normalized.split(/[\\/]/).filter(Boolean).at(-1);
  return name || path;
}

function parseWorkspace(value: unknown): RecentWorkspace | null {
  if (!isRecord(value)) return null;
  const id = text(value.id);
  const name = text(value.name);
  const path = text(value.path);
  const { lastOpenedAt, usedAt } = value;
  const profileId = text(value.profileId);
  if (!id || !name || !path || typeof lastOpenedAt !== "number") return null;
  return {
    id,
    name,
    path,
    lastOpenedAt,
    ...(typeof usedAt === "number" && Number.isFinite(usedAt)
      ? { usedAt }
      : {}),
    ...(profileId ? { profileId } : {}),
  };
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}
