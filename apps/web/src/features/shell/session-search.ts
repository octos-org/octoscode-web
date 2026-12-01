/**
 * N26's session search, shared with N86's palette: a session matches when
 * its title, its folder's name or path, or its last prompt holds the query.
 */
export function sessionMatchesQuery(
  session: {
    title: string;
    lastPrompt?: string | null | undefined;
    workspaceLabel: string;
    workspacePath?: string | undefined;
    tags?: readonly string[] | undefined;
  },
  query: string,
): boolean {
  const needle = query.trim().toLocaleLowerCase();
  return [
    session.title,
    session.workspaceLabel,
    session.workspacePath,
    session.lastPrompt,
    ...(session.tags ?? []),
  ].some((value) => value?.toLocaleLowerCase().includes(needle));
}
