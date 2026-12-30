import {
  CORE_UI_METHODS,
  supportsMethod,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octospace-client/protocol";
import { workspaceName } from "../workspace/workspace-recents.ts";
import {
  loadRecentOutputsBatch,
  orderSessionsForRecentOutputs,
  RECENT_OUTPUT_SESSION_PAGE,
  type RecentOutputRecord,
  type RecentOutputSession,
} from "./recent-outputs-model.ts";
import {
  isVisibleEntry,
  mergeSpaceFiles,
  parentFolder,
  podcastSpaceFile,
  rootKey,
  videoSpaceFile,
  workspaceFile,
  type SpaceFile,
  type SpaceFolder,
} from "./space-model.ts";

export interface SpacePage {
  files: SpaceFile[];
  sessions: ReadonlyMap<string, RecentOutputSession>;
  failed: number;
  more: boolean;
}

type FolderPage = SpaceFolder & { cursor?: string };
type WorkspaceClient = Pick<
  OctosUiClient,
  "isSlim" | "listSessions" | "sessionFilesCommands" | "hydrateSession"
> & {
  mediaProxyCommands?: OctosUiClient["mediaProxyCommands"];
};

async function loadStudioMediaFiles(
  client: WorkspaceClient,
  profileId: string,
  signal: AbortSignal,
): Promise<SpaceFile[]> {
  if (!client.mediaProxyCommands || signal.aborted) return [];
  try {
    const api = await client.mediaProxyCommands();
    if (signal.aborted) return [];
    const [podcastsRes, videosRes] = await Promise.allSettled([
      api.listPodcasts(signal),
      api.listVideos(signal),
    ]);
    const files: SpaceFile[] = [];
    if (podcastsRes.status === "fulfilled") {
      for (const pod of podcastsRes.value) {
        files.push(podcastSpaceFile(pod, profileId));
      }
    }
    if (videosRes.status === "fulfilled") {
      for (const vid of videosRes.value) {
        files.push(videoSpaceFile(vid, profileId));
      }
    }
    return files;
  } catch {
    return [];
  }
}

async function listSessions(
  client: WorkspaceClient,
  known: readonly RecentOutputSession[],
  profile: string,
  signal: AbortSignal,
) {
  const sessions = new Map(
    known
      .filter((session) => !profile || session.profileId === profile)
      .map((session) => [session.sessionId, session]),
  );
  const limit = 100;
  for (let offset = 0; !signal.aborted; offset += limit) {
    const page = await client.listSessions({ limit, offset });
    for (const row of page.sessions) {
      if (
        !row.workspace_root ||
        !row.profile_id ||
        (profile && row.profile_id !== profile)
      )
        continue;
      const updated = Date.parse(row.updated_at ?? "");
      sessions.set(row.id, {
        sessionId: row.id,
        profileId: row.profile_id,
        workspaceRoot: row.workspace_root,
        workspaceLabel: workspaceName(row.workspace_root),
        workMode: row.work_mode ?? "code",
        title: row.title ?? null,
        updatedAt: Number.isFinite(updated) ? updated : null,
      });
    }
    if (page.sessions.length < limit) break;
  }
  return [...sessions.values()];
}

// List metadata only. Previews and visible grid thumbnails read file contents
// using the selected file's session.
export async function* spacePages(
  client: WorkspaceClient,
  capabilities: UiProtocolCapabilities,
  known: readonly RecentOutputSession[],
  profile: string,
  signal: AbortSignal,
): AsyncGenerator<SpacePage> {
  const canList =
    client.isSlim && supportsMethod(capabilities, CORE_UI_METHODS.SESSION_LIST);
  const tree = supportsMethod(capabilities, CORE_UI_METHODS.SESSION_FILES_LIST);
  const hydrate = supportsMethod(capabilities, CORE_UI_METHODS.SESSION_HYDRATE);
  const ordered = orderSessionsForRecentOutputs(
    canList ? await listSessions(client, known, profile, signal) : known,
  );
  const sessions = new Map(ordered.map((s) => [s.sessionId, s]));
  const roots = new Set<string>();
  const folders: FolderPage[] = [];
  const listed: SpaceFile[] = await loadStudioMediaFiles(
    client,
    profile,
    signal,
  );
  const deliveries: RecentOutputRecord[] = [];
  let failed = 0;
  let cursor = 0;
  do {
    if (signal.aborted) return;
    const batch = ordered.slice(cursor, cursor + RECENT_OUTPUT_SESSION_PAGE);
    cursor += batch.length;
    if (tree) {
      for (const session of batch) {
        const key = rootKey(session);
        if (!session.workspaceRoot || roots.has(key)) continue;
        roots.add(key);
        folders.push({ session, path: "" });
      }
    }
    if (hydrate && batch.length) {
      const result = await loadRecentOutputsBatch(client, batch, signal);
      deliveries.push(...result.records);
      failed += result.failedSessions + result.inaccessibleSessions;
    }
    let remaining = 32;
    while (!signal.aborted && folders.length && remaining > 0) {
      const jobs = folders.splice(0, Math.min(4, remaining));
      remaining -= jobs.length;
      const results = await Promise.allSettled(
        jobs.map(async ({ session, path, cursor }) => {
          const commands = await client.sessionFilesCommands(session.sessionId);
          return commands.list(path, cursor);
        }),
      );
      for (const [i, result] of results.entries()) {
        if (result.status === "rejected") {
          failed++;
          continue;
        }
        const { session, path } = jobs[i]!;
        const { entries, nextCursor } = result.value;
        for (const entry of entries) {
          if (
            !isVisibleEntry(entry, session.workspaceRoot) ||
            parentFolder(entry.path) !== path
          )
            continue;
          if (entry.kind === "dir") {
            folders.push({ session, path: entry.path });
          } else {
            listed.push(workspaceFile(session, entry));
          }
        }
        if (nextCursor) folders.push({ session, path, cursor: nextCursor });
      }
    }
    if (signal.aborted) return;
    yield {
      files: mergeSpaceFiles(deliveries, listed),
      sessions,
      failed,
      more: cursor < ordered.length || folders.length > 0,
    };
  } while (cursor < ordered.length || folders.length > 0);
}
