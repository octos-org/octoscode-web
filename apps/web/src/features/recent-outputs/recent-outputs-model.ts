import {
  isRecord,
  type ProjectionEnvelopeV2,
  type SessionHydrateParams,
  type SessionHydrateResult,
} from "@octos-org/octoscode-client/protocol";
import {
  artifactExtension,
  artifactKind,
  type ArtifactKind,
} from "../artifact-preview/artifact-kind.ts";
import { attachmentName } from "../timeline/attachments.ts";
import { isInternalScratchPath } from "../timeline/artifact-tools.ts";

type RecentOutputCategory =
  "document" | "code" | "data" | "image" | "media" | "other";

export type RecentOutputFilter = "all" | RecentOutputCategory;

export const RECENT_OUTPUT_FILTERS: readonly RecentOutputFilter[] = [
  "all",
  "document",
  "code",
  "data",
  "image",
  "media",
  "other",
];

export const RECENT_OUTPUT_SESSION_PAGE = 24;

export interface RecentOutputSession {
  sessionId: string;
  profileId: string;
  workspaceRoot: string;
  workspaceLabel: string;
  workMode: "chat" | "code";
  title: string | null;
  updatedAt: number | null;
}

export interface RecentOutputRecord {
  id: string;
  reference: string;
  name: string;
  kind: ArtifactKind;
  category: RecentOutputCategory;
  sessionId: string;
  profileId: string;
  workspaceRoot: string;
  workspaceLabel: string;
  workMode: "chat" | "code";
  deliveredAtMs: number | null;
  turnId: string | null;
  sizeBytes?: number;
}

export interface RecentOutputHydrateClient {
  hydrateSession(params: SessionHydrateParams): Promise<SessionHydrateResult>;
}

function categoryOfArtifactKind(kind: ArtifactKind): RecentOutputCategory {
  switch (kind) {
    case "markdown":
    case "pdf":
    case "html":
    case "text":
      return "document";
    case "code":
      return "code";
    case "csv":
    case "json":
    case "yaml":
      return "data";
    case "image":
    case "svg":
      return "image";
    case "audio":
    case "video":
      return "media";
    case "unsupported":
      return "other";
  }
}

export function formatTypeLabel(
  reference: string,
  kind: ArtifactKind,
): { key: string; literal?: string } {
  const ext = artifactExtension(reference);
  switch (kind) {
    case "markdown":
      return { key: "Markdown", literal: "Markdown" };
    case "pdf":
      return { key: "PDF", literal: "PDF" };
    case "html":
      return { key: "HTML", literal: "HTML" };
    case "csv":
      return { key: "CSV", literal: "CSV" };
    case "json":
      return { key: "JSON", literal: "JSON" };
    case "yaml":
      return { key: "YAML", literal: "YAML" };
    case "svg":
      return { key: "SVG", literal: "SVG" };
    case "image":
      return ext
        ? { key: ext.toUpperCase(), literal: ext.toUpperCase() }
        : { key: "Image" };
    case "audio":
      return { key: "Audio" };
    case "video":
      return { key: "Video" };
    case "code":
      return ext
        ? { key: ext.toUpperCase(), literal: ext.toUpperCase() }
        : { key: "Code" };
    case "text":
      return { key: "Text" };
    case "unsupported":
      return ext
        ? { key: ext.toUpperCase(), literal: ext.toUpperCase() }
        : { key: "File" };
  }
}

function deliveredSizesFromEnvelopes(
  envelopes: readonly ProjectionEnvelopeV2[] | undefined,
): Map<string, number> {
  const sizes = new Map<string, number>();
  for (const envelope of envelopes ?? []) {
    if (envelope.payload.type !== "file_attached") continue;
    const data = envelope.payload.data;
    if (!isRecord(data)) continue;
    const path = typeof data.path === "string" ? data.path : "";
    const size = data.size_bytes;
    if (
      path &&
      typeof size === "number" &&
      Number.isSafeInteger(size) &&
      size > 0
    ) {
      sizes.set(path, size);
    }
  }
  return sizes;
}

function parseTimestampMs(raw: string | undefined): number | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Extracts delivered files strictly from existing assistant delivery messages
 * returned by `session/hydrate`. Never scans workspace files or invents entries.
 */
function extractSessionDeliveries(
  session: RecentOutputSession,
  hydrated: SessionHydrateResult,
): RecentOutputRecord[] {
  if (hydrated.session_id !== session.sessionId) return [];
  const sizes = deliveredSizesFromEnvelopes(
    hydrated.replayed_projection_envelopes ?? hydrated.replayed_envelopes,
  );
  const byReference = new Map<
    string,
    { record: RecentOutputRecord; seq: number }
  >();
  for (const message of hydrated.messages ?? []) {
    if (message.role !== "assistant") continue;
    const media = message.media;
    if (!Array.isArray(media) || media.length === 0) continue;
    const deliveredAtMs = parseTimestampMs(message.persisted_at);
    for (const rawRef of media) {
      const reference = typeof rawRef === "string" ? rawRef.trim() : "";
      if (!reference || isInternalScratchPath(reference, session.workspaceRoot))
        continue;
      const name = attachmentName(reference);
      const kind = artifactKind(reference);
      const category = categoryOfArtifactKind(kind);
      const sizeBytes = sizes.get(reference);
      const record: RecentOutputRecord = {
        id: `${session.sessionId}\0${reference}`,
        reference,
        name,
        kind,
        category,
        sessionId: session.sessionId,
        profileId: session.profileId,
        workspaceRoot: session.workspaceRoot,
        workspaceLabel: session.workspaceLabel,
        workMode: session.workMode,
        deliveredAtMs,
        turnId: message.turn_id ?? null,
        ...(sizeBytes !== undefined ? { sizeBytes } : {}),
      };
      const existing = byReference.get(reference);
      if (
        !existing ||
        (deliveredAtMs ?? -Infinity) >
          (existing.record.deliveredAtMs ?? -Infinity) ||
        (deliveredAtMs === existing.record.deliveredAtMs &&
          message.seq >= existing.seq)
      ) {
        byReference.set(reference, { record, seq: message.seq });
      }
    }
  }
  return [...byReference.values()].map((entry) => entry.record);
}

export function sortRecentOutputs(
  records: readonly RecentOutputRecord[],
): RecentOutputRecord[] {
  return [...records].sort(
    (a, b) =>
      (b.deliveredAtMs ?? -Infinity) - (a.deliveredAtMs ?? -Infinity) ||
      a.name.localeCompare(b.name) ||
      a.sessionId.localeCompare(b.sessionId) ||
      a.reference.localeCompare(b.reference),
  );
}

export function filterRecentOutputs(
  records: readonly RecentOutputRecord[],
  filter: RecentOutputFilter,
): RecentOutputRecord[] {
  if (filter === "all") return [...records];
  return records.filter((record) => record.category === filter);
}

/** N86: every word must appear in the name, folder or type; newest first. */
export function searchRecentOutputs(
  records: readonly RecentOutputRecord[],
  query: string,
  translate: (key: string) => string = (key) => key,
): RecentOutputRecord[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return sortRecentOutputs(
    records.filter((record) => {
      const type = formatTypeLabel(record.reference, record.kind);
      const text = [
        record.name,
        record.workspaceLabel,
        type.literal ?? translate(type.key),
      ]
        .join("\n")
        .toLocaleLowerCase();
      return words.every((word) => text.includes(word));
    }),
  );
}

export function countByCategory(
  records: readonly RecentOutputRecord[],
): Record<RecentOutputFilter, number> {
  const counts: Record<RecentOutputFilter, number> = {
    all: records.length,
    document: 0,
    code: 0,
    data: 0,
    image: 0,
    media: 0,
    other: 0,
  };
  for (const record of records) {
    counts[record.category] += 1;
  }
  return counts;
}

export function orderSessionsForRecentOutputs(
  sessions: readonly RecentOutputSession[],
): RecentOutputSession[] {
  return [...sessions].sort(
    (a, b) =>
      (b.updatedAt ?? -Infinity) - (a.updatedAt ?? -Infinity) ||
      a.sessionId.localeCompare(b.sessionId),
  );
}

function isMissingOrForbiddenSessionError(reason: unknown): boolean {
  const msg =
    reason instanceof Error
      ? reason.message
      : typeof reason === "string"
        ? reason
        : "";
  return /unknown_session|unknown session|not found|forbidden|unauthorized|-32004/i.test(
    msg,
  );
}

export interface LoadRecentOutputsResult {
  records: RecentOutputRecord[];
  /** Sessions that failed with a transient error (not missing/forbidden). */
  failedSessions: number;
  /** Sessions skipped because the server reported them gone or inaccessible. */
  inaccessibleSessions: number;
}

/**
 * Hydrates a bounded batch of authorized sessions with limited concurrency so
 * opening Recent outputs never stampedes Core or touches unowned sessions.
 */
export async function loadRecentOutputsBatch(
  client: RecentOutputHydrateClient,
  sessions: readonly RecentOutputSession[],
  signal?: AbortSignal,
  concurrency = 4,
): Promise<LoadRecentOutputsResult> {
  const records: RecentOutputRecord[] = [];
  let failedSessions = 0;
  let inaccessibleSessions = 0;
  let cursor = 0;
  const workerCount = Math.min(Math.max(1, concurrency), sessions.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < sessions.length && !signal?.aborted) {
      const session = sessions[cursor++]!;
      try {
        const hydrated = await client.hydrateSession({
          session_id: session.sessionId,
          include: ["messages"],
        });
        if (signal?.aborted) return;
        records.push(...extractSessionDeliveries(session, hydrated));
      } catch (reason) {
        if (signal?.aborted) return;
        if (isMissingOrForbiddenSessionError(reason)) {
          inaccessibleSessions += 1;
        } else {
          failedSessions += 1;
        }
      }
    }
  });
  await Promise.all(workers);
  return {
    records: sortRecentOutputs(records),
    failedSessions,
    inaccessibleSessions,
  };
}
