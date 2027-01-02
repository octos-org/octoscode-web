/**
 * The workspace file tree over `session/files.list`'s tree fields
 * (UPCR-2026-RDA916EB5, T-0416/#3046). A tree request asks for one folder's
 * immediate children; the entry `path` is workspace-relative and feeds
 * `session/files.read` directly.
 */

export interface WorkspaceTreeEntry {
  /** The entry's own name (the path's last segment). */
  name: string;
  /** Workspace-relative path, safe for `session/files.read`. */
  path: string;
  kind: "file" | "dir";
  symlink?: true;
  sizeBytes?: number;
  modifiedAt?: number;
}

export interface WorkspaceTreePage {
  entries: WorkspaceTreeEntry[];
  /** Present when more entries follow; pass back as `cursor`. */
  nextCursor: string | null;
}

import { CORE_UI_METHODS } from "./generated/core-contract.ts";
import { isRecord } from "./rpc.ts";

type Rpc = (method: string, params: unknown) => Promise<unknown>;

/** The wire shape only; a workspace-relative path with no escapes. */
function workspaceRelativePath(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  if (
    value.startsWith("/") ||
    value.includes("\\") ||
    /^[A-Za-z]:/.test(value) ||
    value.split("/").includes("..")
  )
    return null;
  return value;
}

/**
 * One folder's page from the tree listing. Malformed payloads, including a
 * flat listing without `kind`, throw: an answer this client cannot read is a
 * server fault.
 */
export async function listWorkspaceTree(
  rpc: Rpc,
  sessionId: string,
  options: {
    prefix?: string;
    path?: string;
    limit?: number;
    cursor?: string;
  } = {},
): Promise<WorkspaceTreePage> {
  const params: Record<string, unknown> = { session_id: sessionId };
  if (options.prefix !== undefined) {
    params.prefix = options.prefix;
    params.depth = 1;
  }
  if (options.path !== undefined) params.path = options.path;
  if (options.limit !== undefined) params.limit = options.limit;
  if (options.cursor !== undefined) params.cursor = options.cursor;
  const result = await rpc(CORE_UI_METHODS.SESSION_FILES_LIST, params);
  const isSlimEntries =
    isRecord(result) &&
    !Array.isArray(result.files) &&
    Array.isArray(result.entries);
  const rawList = isRecord(result)
    ? Array.isArray(result.files)
      ? result.files
      : Array.isArray(result.entries)
        ? result.entries
        : null
    : null;
  if (!rawList)
    throw new Error("session/files.list returned an unreadable result");
  const entries: WorkspaceTreeEntry[] = [];
  for (const entry of rawList) {
    const name = isRecord(entry)
      ? typeof entry.filename === "string" && entry.filename
        ? entry.filename
        : typeof entry.name === "string" && entry.name
          ? entry.name
          : null
      : null;
    const kind =
      isRecord(entry) && isSlimEntries && entry.kind === "symlink"
        ? "file"
        : isRecord(entry) && (entry.kind === "file" || entry.kind === "dir")
          ? entry.kind
          : null;
    if (!isRecord(entry) || !kind || !name)
      throw new Error("session/files.list returned an unreadable tree entry");
    const path = workspaceRelativePath(entry.path);
    if (path === null)
      throw new Error(
        "session/files.list returned an entry outside the workspace",
      );
    const size = entry.size_bytes;
    const modified =
      typeof entry.modified_at === "string"
        ? Date.parse(entry.modified_at)
        : NaN;
    entries.push({
      name,
      path,
      kind,
      ...(entry.kind === "symlink" ? { symlink: true as const } : {}),
      ...(typeof size === "number" && Number.isSafeInteger(size) && size >= 0
        ? { sizeBytes: size }
        : {}),
      ...(Number.isFinite(modified) ? { modifiedAt: modified } : {}),
    });
  }
  return {
    entries,
    nextCursor:
      isRecord(result) &&
      typeof result.next_cursor === "string" &&
      result.next_cursor
        ? result.next_cursor
        : null,
  };
}
