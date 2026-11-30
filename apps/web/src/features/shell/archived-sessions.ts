/**
 * N77: archiving hides a session from the lists in this browser. Core has no
 * archive, so nothing changes on the server: the session keeps running its
 * schedule, other browsers still list it, and Restore brings it back here.
 * The list shares the drafts' server-and-user scope, under its own prefix.
 */
export interface ArchivedSession {
  /** The sidebar row key: workspace, profile and session id. */
  key: string;
  title: string;
  workspace: string;
  archivedAt: number;
}

const MAX_ARCHIVED = 5_000;

export function loadArchivedSessions(
  scope: string,
  storage: Pick<Storage, "getItem"> = window.localStorage,
): ArchivedSession[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(scope) ?? "[]");
    return Array.isArray(value) ? value.filter(isArchivedSession) : [];
  } catch {
    return [];
  }
}

/** False when this browser refused the write: nothing was archived. */
export function saveArchivedSessions(
  scope: string,
  sessions: readonly ArchivedSession[],
  storage: Pick<Storage, "setItem" | "removeItem"> = window.localStorage,
): boolean {
  try {
    if (sessions.length) {
      storage.setItem(scope, JSON.stringify(sessions.slice(-MAX_ARCHIVED)));
    } else storage.removeItem(scope);
    return true;
  } catch {
    return false;
  }
}

function isArchivedSession(value: unknown): value is ArchivedSession {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<ArchivedSession>;
  return (
    typeof entry.key === "string" &&
    typeof entry.title === "string" &&
    typeof entry.workspace === "string" &&
    typeof entry.archivedAt === "number"
  );
}
