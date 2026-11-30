// N77: where this browser keeps its archive. Kept apart from the archive
// itself, so the connect screen's Forget does not load it.
const DRAFTS = "octoscode-web.draft.v1:";
const ARCHIVED = "octoscode-web.archived.v1:";

/** The archive shares the drafts' server-and-user scope, under its own key. */
export function archivedScope(draftScope: string): string {
  return ARCHIVED + draftScope.slice(DRAFTS.length);
}

/** Forget removes the archive of that server and user. */
export function clearArchivedSessions(
  scope: string,
  storage: Pick<Storage, "removeItem"> = window.localStorage,
): void {
  try {
    storage.removeItem(scope);
  } catch {
    // An unreadable store holds nothing to clear.
  }
}
