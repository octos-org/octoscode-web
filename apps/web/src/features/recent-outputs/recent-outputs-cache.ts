import {
  loadRecentOutputsBatch,
  type LoadRecentOutputsResult,
  type RecentOutputHydrateClient,
  type RecentOutputSession,
} from "./recent-outputs-model.ts";

/**
 * N86: the newest sessions' deliveries, read once with N82's own loader and
 * kept for the Recent outputs page and the palette alike, per connection. The
 * same sessions at the same update share one read; Refresh reads again.
 * Nothing reloads on its own.
 */
const loaded = new WeakMap<
  RecentOutputHydrateClient,
  { signature: string; result: Promise<LoadRecentOutputsResult> }
>();

export function recentOutputsSignature(
  sessions: readonly RecentOutputSession[],
): string {
  return sessions
    .map((row) =>
      JSON.stringify([
        row.profileId,
        row.workspaceRoot,
        row.sessionId,
        row.updatedAt,
      ]),
    )
    .join("\n");
}

export function loadRecentOutputs(
  client: RecentOutputHydrateClient,
  sessions: readonly RecentOutputSession[],
  refresh = false,
): Promise<LoadRecentOutputsResult> {
  const signature = recentOutputsSignature(sessions);
  const known = loaded.get(client);
  if (!refresh && known?.signature === signature) return known.result;
  const result = loadRecentOutputsBatch(client, sessions);
  loaded.set(client, { signature, result });
  result.catch(() => {
    if (loaded.get(client)?.result === result) loaded.delete(client);
  });
  return result;
}
