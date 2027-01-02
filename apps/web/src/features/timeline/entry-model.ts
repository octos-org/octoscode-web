/**
 * Transcript entry shape and the few reducers the app shell needs before any
 * transcript rendering exists.
 *
 * `model.ts` owns the full notification fold (hydrate, projection envelopes,
 * tool coalescing). That machinery is only reachable once a Session is open,
 * so it must not ride in the entry chunk. The shell itself only ever needs the
 * entry type, the system-notice writer and the activity label, and those live
 * here as a leaf module with no transcript dependencies.
 */
import type { FailureFacts } from "../error/diagnostics.tsx";
import {
  CORE_UI_METHODS,
  isRecord,
  parseProjectionEnvelope,
  type CitationRef,
  type RpcNotification,
  type TurnMedia,
} from "@octos-org/octospace-client/protocol";

export type TimelineKind =
  "user" | "assistant" | "reasoning" | "tool" | "system";
export type TimelineStatus = "running" | "complete" | "error" | "info";

export interface RecoveryPrompt {
  text: string;
  media: readonly TurnMedia[];
}

export interface TimelineTurnUsage {
  input: number;
  output: number;
  cacheRead?: number;
  cacheWrite?: number;
  semanticBoundaryId?: string;
  semanticRestoredTokens?: number;
  semanticAnchorCount?: number;
  tokPerS?: number;
}

export interface TimelineEntry {
  id: string;
  kind: TimelineKind;
  title: string;
  /**
   * The title is server data (a durable message's own role), shown verbatim:
   * system rows otherwise read their title as client copy and translate it,
   * and a role such as "system" would become a catalog label (T-0460).
   */
  serverTitle?: true;
  body: string;
  status: TimelineStatus;
  statusLabel?: string;
  turnId?: string;
  messageId?: string;
  streamId?: string;
  turnSettled?: true;
  toolSettled?: true;
  /** Keep the full persisted result when late tool previews arrive. */
  durableToolOutput?: true;
  /** Core's file mutation tool reported its read-only filesystem denial. */
  readOnlyWriteDenied?: boolean;
  latestTurnOutcome?: string;
  terminalErrorCode?: string;
  /** N90: a client notice's underlying failure, shown under its details. */
  failure?: FailureFacts;
  /** The thread contains only its first user input and its failure receipt. */
  failedBeforeWork?: true;
  /** The original upload references, before Core replaces them with landed paths. */
  submittedMedia?: readonly TurnMedia[];
  turnUsage?: TimelineTurnUsage | undefined;
  toolArguments?: string | undefined;
  /** Explicit terminal state from this owner's hydrate/live lifecycle. */
  textTerminal?: "completed" | "errored" | "interrupted";
  omittedCount?: number;
  /**
   * Files delivered with a user or assistant message (server paths or upload
   * handles). Rendered as attachments, never as part of `body`.
   */
  media?: readonly string[];
  unavailableMedia?: readonly string[];
  /** Verified inline `[N]` citations returned on notebook-grounded replies. */
  citations?: readonly CitationRef[];
  /** Server path from an output file_attached envelope, even without a byte count. */
  deliveredPath?: string;
  /** Authoritative delivered sizes from file_attached envelopes, keyed by path. */
  attachmentSizes?: Readonly<Record<string, number>>;
  /** Explicit path argument of a successful write_file/edit_file call. */
  artifactPath?: string;
  /** Durable turn timing from session/hydrate, independent of tool card time. */
  turnStartedAtMs?: number;
  turnEndedAtMs?: number;
  /** Server reported live model/tool activity on this running turn before hydrate. */
  turnHasModelActivity?: boolean;
  /** First-seen wall-clock for a streamed block (duration in fold headers). */
  startedAtMs?: number;
  /** Latest stream time while running; final time once settled. */
  endedAtMs?: number;
}

export function timelineActivity(
  entries: readonly TimelineEntry[],
  activeTurnId: string | null,
): string | null {
  if (!activeTurnId || hasTerminal(entries, activeTurnId)) return null;
  const turn = entries.filter((entry) => entry.turnId === activeTurnId);
  const tool = turn.findLast(
    (entry) => entry.kind === "tool" && entry.status === "running",
  );
  if (tool) return `Running ${tool.title}…`;
  const current = turn.findLast(
    (entry) => entry.kind === "assistant" || entry.kind === "reasoning",
  );
  if (current?.status === "running") {
    return current.kind === "reasoning" ? "Thinking…" : "Writing response…";
  }
  return turn.some((entry) => entry.kind === "tool")
    ? "Preparing next step…"
    : "Working…";
}

export function addSystemMessage(
  entries: readonly TimelineEntry[],
  id: string,
  title: string,
  body: string,
  status: TimelineStatus = "info",
  failure?: FailureFacts,
): TimelineEntry[] {
  return upsert(entries, {
    id,
    kind: "system",
    title,
    body,
    status,
    ...(failure ? { failure } : {}),
  });
}

export function terminalTurnId(notification: RpcNotification): string | null {
  if (
    notification.method === CORE_UI_METHODS.TURN_COMPLETED ||
    notification.method === CORE_UI_METHODS.TURN_ERROR
  ) {
    return isRecord(notification.params) &&
      typeof notification.params.turn_id === "string"
      ? notification.params.turn_id
      : null;
  }
  if (notification.method !== CORE_UI_METHODS.PROJECTION_ENVELOPE) return null;
  const envelope = parseProjectionEnvelope(notification.params);
  return envelope?.payload.type === "turn_terminal" ? envelope.turn_id : null;
}

export function hasTerminal(
  entries: readonly TimelineEntry[],
  turnId: string,
): boolean {
  // N89: hydrating a long session asks this for every replayed tool event;
  // the fence id is built once per call, not once per entry.
  const fence = `terminal:${turnId}`;
  return entries.some(
    (entry) =>
      entry.id === fence ||
      (entry.turnId === turnId &&
        (entry.turnSettled || entry.textTerminal !== undefined)),
  );
}

export function nextNoticeId(
  entries: readonly TimelineEntry[],
  prefix: string,
): string {
  let ordinal = entries.length;
  while (entries.some((entry) => entry.id === `${prefix}:${ordinal}`)) {
    ordinal += 1;
  }
  return `${prefix}:${ordinal}`;
}

export function upsert(
  entries: readonly TimelineEntry[],
  next: TimelineEntry,
): TimelineEntry[] {
  const index = entries.findIndex((entry) => entry.id === next.id);
  if (index < 0) return [...entries, next];
  const previous = entries[index];
  // A hydrated terminal fence survives later canonical refinement of the row.
  if (
    previous?.textTerminal &&
    previous.turnId === next.turnId &&
    next.textTerminal === undefined
  )
    next = { ...next, textTerminal: previous.textTerminal };
  const updated = entries.slice();
  updated[index] = next;
  return updated;
}

/** The system row's title when Core accepts a steer into the running turn. */
export const STEERING_ACCEPTED = "Steering accepted";
