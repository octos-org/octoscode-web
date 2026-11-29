import type { SessionOpened } from "@octos-org/octoscode-client/protocol";
import { isRecord } from "../../shared/guards.ts";

const MAX_KNOWN_SESSIONS = 100;
const LIMITS = {
  sessionId: 1_024,
  profileId: 512,
  workspaceRoot: 4_096,
} as const;

export interface ForkOrigin {
  parentSessionId: string;
  copiedMessages: number;
  turn: number | null;
}

/**
 * A Session reference this browser tab has successfully opened.
 *
 * This is deliberately not a server catalog. It contains only the minimum
 * routing metadata from confirmed opens and forks, plus a recency timestamp. In
 * particular, conversation titles, prompts, credentials, and model output do
 * not belong in this cache.
 */
export interface KnownSessionRef {
  sessionId: string;
  profileId: string;
  workspaceRoot: string;
  lastOpenedAt: number;
  /** Set only for a chat (server `work_mode`); a Code session omits it. */
  workMode?: "chat";
  fork?: ForkOrigin;
}

/**
 * Project one decoded session/open result into the bounded tab cache schema.
 * Missing scope proof fails closed: older servers that omit profile or
 * workspace identity remain current-session-only.
 */
export function knownSessionFromOpened(
  opened: SessionOpened,
  now = Date.now(),
): KnownSessionRef | null {
  const sessionId = boundedText(opened.session_id, LIMITS.sessionId);
  const profileId = boundedText(opened.active_profile_id, LIMITS.profileId);
  const workspaceRoot = boundedText(
    opened.workspace_root,
    LIMITS.workspaceRoot,
  );
  const lastOpenedAt = timestamp(now);
  if (!sessionId || !profileId || !workspaceRoot || lastOpenedAt === null) {
    return null;
  }
  return {
    sessionId,
    profileId,
    workspaceRoot,
    lastOpenedAt,
    ...(opened.work_mode === "chat" ? { workMode: "chat" as const } : {}),
  };
}

/** Parse untrusted browser state without accepting a partially valid catalog. */
export function parseKnownSessionRegistry(value: unknown): KnownSessionRef[] {
  if (!Array.isArray(value) || value.length > MAX_KNOWN_SESSIONS) return [];
  const parsed = value.map(parseKnownSession);
  if (parsed.some((entry) => entry === null)) return [];
  return canonicalize(parsed as KnownSessionRef[]);
}

/** Refresh recency without moving an existing Session's navigation position. */
export function rememberKnownSession(
  current: readonly KnownSessionRef[],
  opened: SessionOpened,
  now = Date.now(),
  fork?: ForkOrigin,
): KnownSessionRef[] {
  const next = knownSessionFromOpened(opened, now);
  if (!next) return canonicalize(current);
  const nextKey = knownSessionKey(next);
  const existing = current.find((entry) => knownSessionKey(entry) === nextKey);
  const origin = fork ?? existing?.fork;
  if (origin) next.fork = origin;
  return canonicalize(
    existing
      ? current.map((entry) =>
          knownSessionKey(entry) === nextKey ? next : entry,
        )
      : [next, ...current],
  );
}

/** The compatibility identity is a tuple until Core provides an opaque SessionRef. */
export function knownSessionKey(
  session: Pick<KnownSessionRef, "sessionId" | "profileId" | "workspaceRoot">,
): string {
  return JSON.stringify([
    session.workspaceRoot,
    session.profileId,
    session.sessionId,
  ]);
}

function canonicalize(entries: readonly KnownSessionRef[]): KnownSessionRef[] {
  const byKey = new Map<string, KnownSessionRef>();
  for (const entry of entries) {
    const key = knownSessionKey(entry);
    const previous = byKey.get(key);
    if (!previous || entry.lastOpenedAt > previous.lastOpenedAt) {
      byKey.set(key, entry);
    }
  }
  const expired = [...byKey.values()]
    .sort(compareRecency)
    .slice(MAX_KNOWN_SESSIONS);
  for (const entry of expired) {
    byKey.delete(knownSessionKey(entry));
  }
  return [...byKey.values()];
}

function parseKnownSession(value: unknown): KnownSessionRef | null {
  if (!isRecord(value)) return null;
  const sessionId = boundedText(value.sessionId, LIMITS.sessionId);
  const profileId = boundedText(value.profileId, LIMITS.profileId);
  const workspaceRoot = boundedText(value.workspaceRoot, LIMITS.workspaceRoot);
  const lastOpenedAt = timestamp(value.lastOpenedAt);
  if (!sessionId || !profileId || !workspaceRoot || lastOpenedAt === null) {
    return null;
  }
  const fork = parseForkOrigin(value.fork, sessionId);
  return {
    sessionId,
    profileId,
    workspaceRoot,
    lastOpenedAt,
    ...(fork ? { fork } : {}),
    ...(value.workMode === "chat" ? { workMode: "chat" as const } : {}),
  };
}

function parseForkOrigin(
  origin: unknown,
  sessionId: string,
): ForkOrigin | undefined {
  if (!isRecord(origin)) return undefined;
  const parent = boundedText(origin.parentSessionId, LIMITS.sessionId);
  return parent &&
    parent !== sessionId &&
    typeof origin.copiedMessages === "number" &&
    Number.isSafeInteger(origin.copiedMessages) &&
    origin.copiedMessages >= 0 &&
    (origin.turn === null ||
      (typeof origin.turn === "number" &&
        Number.isSafeInteger(origin.turn) &&
        origin.turn >= 0 &&
        origin.turn <= origin.copiedMessages))
    ? {
        parentSessionId: parent,
        copiedMessages: origin.copiedMessages,
        turn: origin.turn,
      }
    : undefined;
}

function boundedText(value: unknown, limit: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text && text.length <= limit ? text : null;
}

function timestamp(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function compareRecency(left: KnownSessionRef, right: KnownSessionRef): number {
  return right.lastOpenedAt - left.lastOpenedAt;
}
