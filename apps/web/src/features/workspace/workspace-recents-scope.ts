/**
 * Where the recent workspaces live, apart from the list itself, so the
 * connect screen's Forget does not load the list code.
 */
const STORAGE_PREFIX = "octoscode.product.workspace-recents.v2";
const LEGACY_STORAGE_PREFIX = "octoscode.product.workspace-recents.v1";

export function recentsStorageKey(endpoint: string): string {
  return `${STORAGE_PREFIX}:${encodeURIComponent(endpoint.trim())}`;
}

/**
 * N83: the list one user keeps on one server across tabs, in localStorage,
 * under the drafts' server-and-user scope. Forget clears it.
 */
export function accountRecentsNamespace(draftScope: string): string {
  return `account:${draftScope.slice(draftScope.indexOf(":") + 1)}`;
}

export function clearRecentWorkspaces(
  storage: Pick<Storage, "getItem" | "removeItem">,
  endpoint: string,
): boolean {
  let cleared = true;
  for (const key of [recentsStorageKey(endpoint), legacyStorageKey(endpoint)]) {
    try {
      storage.removeItem(key);
      if (storage.getItem(key) !== null) cleared = false;
    } catch {
      cleared = false;
    }
  }
  return cleared;
}

function legacyStorageKey(endpoint: string): string {
  return `${LEGACY_STORAGE_PREFIX}:${encodeURIComponent(endpoint.trim())}`;
}
