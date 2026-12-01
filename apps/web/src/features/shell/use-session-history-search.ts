import { useEffect, useMemo, useState } from "react";
import type {
  HistoryHit,
  OctosUiClient,
  SearchScope,
} from "@octos-org/octoscode-client/protocol";
import type { ProductSidebarWorkspace } from "./ProductSidebar.tsx";

interface SearchState {
  hits: Map<string, HistoryHit>;
  pending: boolean;
  incomplete: boolean;
}
const EMPTY: SearchState = {
  hits: new Map(),
  pending: false,
  incomplete: false,
};
type Group = [path: string, scope: SearchScope];

export function useSessionHistorySearch(
  client: OctosUiClient | null | undefined,
  authority: string | undefined,
  profile: string | undefined,
  workspaces: readonly ProductSidebarWorkspace[],
  chat: boolean,
  query: string,
): SearchState {
  const groups: Group[] = chat
    ? [["", { work_mode: "chat" }]]
    : workspaces.flatMap((workspace): Group[] =>
        workspace.path && workspace.searchRoot
          ? [[workspace.path, { work_mode: "code", cwd: workspace.searchRoot }]]
          : [],
      );
  const scopes = JSON.stringify(groups);
  const search = useMemo(
    () =>
      client && profile && query && scopes !== "[]"
        ? { client, authority, profile, scopes, query }
        : null,
    [client, authority, profile, scopes, query],
  );
  const [result, setResult] = useState<{
    search: typeof search;
    state: SearchState;
  } | null>(null);
  const tooLong = new TextEncoder().encode(query).length > 256;
  useEffect(() => {
    if (!search || tooLong) return;
    let current = true;
    const timer = setTimeout(async () => {
      const groups: Group[] = JSON.parse(search.scopes);
      const hits = new Map<string, HistoryHit>();
      let incomplete = false;
      // One request at a time. Even a zero-hit page may have a continuation.
      for (const [path, scope] of groups) {
        const groupHits = new Map<string, HistoryHit>();
        const cursors = new Set<string>();
        let next: string | null = null;
        try {
          do {
            const page = await search.client.searchSessionHistory({
              profile_id: search.profile,
              scope,
              query: search.query,
              ...(next ? { cursor: next } : {}),
            });
            if (!current) return;
            for (const hit of page.matches) {
              groupHits.set(
                JSON.stringify([
                  path || hit.workspace_root,
                  search.profile,
                  hit.id,
                ]),
                hit,
              );
            }
            incomplete ||= page.incomplete;
            next = page.next_cursor;
            if (next && cursors.has(next))
              throw new Error("Repeated session search cursor");
            if (next) cursors.add(next);
          } while (next);
          for (const [key, hit] of groupHits) hits.set(key, hit);
        } catch {
          if (!current) return;
          // A failed continuation (including revoked access) invalidates this group's results.
          incomplete = true;
        }
      }
      if (current)
        setResult({ search, state: { hits, incomplete, pending: false } });
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [search, tooLong]);
  if (!search) return EMPTY;
  if (tooLong) return { ...EMPTY, incomplete: true };
  return result?.search === search ? result.state : { ...EMPTY, pending: true };
}
