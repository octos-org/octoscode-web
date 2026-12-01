import { isRecord } from "./rpc.ts";

export const SESSION_HISTORY_SEARCH = "session/history/search";
export type SearchScope =
  { work_mode: "code"; cwd: string } | { work_mode: "chat" };
export interface HistorySearchParams {
  profile_id: string;
  scope: SearchScope;
  query: string;
  cursor?: string;
}
export interface HistoryHit {
  id: string;
  profile_id: string;
  workspace_root: string;
  work_mode: "chat" | "code";
  title: string | null;
  matched: "title" | "user" | "assistant";
  excerpt: string;
}
export interface HistorySearchPage {
  matches: HistoryHit[];
  next_cursor: string | null;
  incomplete: boolean;
}
export function parseHistoryPage(
  value: unknown,
  params: HistorySearchParams,
): HistorySearchPage | null {
  if (
    !isRecord(value) ||
    !Array.isArray(value.matches) ||
    value.matches.length > 50 ||
    !(
      value.next_cursor === null ||
      (typeof value.next_cursor === "string" && value.next_cursor.length > 0)
    ) ||
    typeof value.incomplete !== "boolean"
  )
    return null;
  const matches: HistoryHit[] = [];
  for (const row of value.matches) {
    if (
      !isRecord(row) ||
      typeof row.id !== "string" ||
      !row.id.startsWith(params.profile_id + ":") ||
      row.profile_id !== params.profile_id ||
      row.work_mode !== params.scope.work_mode ||
      typeof row.workspace_root !== "string" ||
      !row.workspace_root ||
      (params.scope.work_mode === "code" &&
        row.workspace_root !== params.scope.cwd) ||
      !(row.title === null || typeof row.title === "string") ||
      !(
        row.matched === "title" ||
        row.matched === "user" ||
        row.matched === "assistant"
      ) ||
      typeof row.excerpt !== "string"
    )
      return null;
    matches.push({
      id: row.id,
      profile_id: params.profile_id,
      workspace_root: row.workspace_root,
      work_mode: params.scope.work_mode,
      title: row.title,
      matched: row.matched,
      excerpt: row.excerpt,
    });
  }
  return {
    matches,
    incomplete: value.incomplete,
    next_cursor: value.next_cursor,
  };
}
