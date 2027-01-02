import {
  normalizeSlimApprovalPayload,
  normalizeSlimUserQuestionPayload,
  parseFileMutationNotice,
} from "./interaction.ts";
import { CORE_UI_METHODS } from "./generated/core-contract.ts";
import { isRecord } from "./rpc.ts";
import { parseCitationList } from "./notebook.ts";
import { parseProjectionEnvelope } from "./projection.ts";
import type {
  HydratedFileMutation,
  HydratedMessage,
  HydratedTurn,
  ImGroupSender,
  ProjectionEnvelopeV2,
  SessionHydrateResult,
  TurnUsageMetrics,
} from "./types.ts";
import {
  copyOptionalStrings,
  isNonNegativeInteger,
  parseUiCursor,
} from "./wire-decoders.ts";

/** Return the persisted row count only for an unbroken, complete history. */
export function completeMessageCount(
  history: SessionHydrateResult,
): number | null {
  const messages = history.messages;
  if (!messages || history.omitted_messages) return null;
  if (history.message_count === undefined) {
    return messages.every((row, index) => row.seq === index)
      ? messages.length
      : null;
  }
  // v2 starts at 1. A tool call precedes and shares its parent record's seq.
  let count = 0;
  for (const [index, row] of messages.entries()) {
    if (row.seq !== count + 1) return null;
    if (row.role === "tool" && messages[index + 1]?.seq === row.seq) continue;
    count++;
  }
  return count === history.message_count ? count : null;
}

export function parseSessionHydrateResult(
  value: unknown,
): SessionHydrateResult | null {
  if (!isRecord(value)) return null;
  // v3-slim SessionHydrateResult: { session, messages, turn_state, approval_scopes }
  if (
    value.session_id === undefined &&
    isRecord(value.session) &&
    typeof value.session.session_id === "string"
  ) {
    const sessionId = value.session.session_id;
    const rawMessages = Array.isArray(value.messages) ? value.messages : [];
    const messages: HydratedMessage[] = [];
    for (const raw of rawMessages) {
      if (
        !isRecord(raw) ||
        !isNonNegativeInteger(raw.seq) ||
        typeof raw.role !== "string" ||
        typeof raw.content !== "string"
      )
        return null;
      const persistedAt =
        typeof raw.created_at === "string"
          ? raw.created_at
          : typeof raw.persisted_at === "string"
            ? raw.persisted_at
            : new Date(0).toISOString();
      const media: string[] = [];
      const unavailable: string[] = [];
      for (const item of Array.isArray(raw.media) ? raw.media : []) {
        if (typeof item === "string") media.push(item);
        else if (isRecord(item) && typeof item.handle === "string") {
          // A v2 path from migration is history only. Never treat it as a
          // workspace read, a preview URL or an attachment to resend.
          if (item.handle.startsWith("v2-ref:")) {
            if (typeof item.filename === "string")
              unavailable.push(item.filename);
          } else if (item.handle) media.push(item.handle);
        }
      }
      if (Array.isArray(raw.tool_calls)) {
        for (const [index, tool] of raw.tool_calls.entries()) {
          if (!isRecord(tool) || typeof tool.name !== "string") continue;
          const toolCallId =
            typeof tool.tool_call_id === "string" && tool.tool_call_id
              ? tool.tool_call_id
              : typeof tool.id === "string" && tool.id
                ? tool.id
                : undefined;
          messages.push({
            seq: raw.seq,
            role: "tool",
            content: typeof tool.output === "string" ? tool.output : "",
            persisted_at: persistedAt,
            media: [],
            is_error: tool.is_error === true,
            tool_name: tool.name,
            ...(toolCallId ? { tool_call_id: toolCallId } : {}),
            ...(typeof raw.turn_id === "string"
              ? { turn_id: raw.turn_id }
              : {}),
            message_id: `${typeof raw.id === "string" && raw.id ? raw.id : raw.seq}:tool:${toolCallId ?? index}`,
          });
        }
      }
      const citations = parseCitationList(raw.citations);
      const usage = parseTurnUsage(raw.usage);
      messages.push({
        seq: raw.seq,
        role: raw.role,
        content: raw.content,
        persisted_at: persistedAt,
        media,
        ...(unavailable.length ? { unavailable_media: unavailable } : {}),
        ...(citations.length ? { citations } : {}),
        ...(usage ? { usage } : {}),
        ...(typeof raw.turn_id === "string"
          ? { turn_id: raw.turn_id, thread_id: raw.turn_id }
          : {}),
        ...(typeof raw.id === "string" ? { message_id: raw.id } : {}),
        ...(typeof raw.reasoning === "string" && raw.reasoning
          ? { reasoning_content: raw.reasoning }
          : {}),
      });
    }
    const turnState = isRecord(value.turn_state) ? value.turn_state : null;
    const activeTurnId =
      turnState?.running === true &&
      typeof turnState.active_turn_id === "string"
        ? turnState.active_turn_id
        : null;
    const turnsById = new Map<string, HydratedTurn>();
    for (const msg of messages) {
      const tid = msg.turn_id;
      if (!tid) continue;
      const prev = turnsById.get(tid);
      if (msg.role === "user") {
        if (!prev) {
          turnsById.set(tid, {
            turn_id: tid,
            state: tid === activeTurnId ? "active" : "interrupted",
            started_at: msg.persisted_at,
          });
        }
      } else if (msg.role === "assistant") {
        turnsById.set(tid, {
          ...(prev ?? { turn_id: tid }),
          turn_id: tid,
          state: tid === activeTurnId ? "active" : "completed",
          completed_at: msg.persisted_at,
          completed_at_durable: true,
        });
      } else if (msg.role === "error") {
        turnsById.set(tid, {
          ...(prev ?? { turn_id: tid }),
          turn_id: tid,
          state: tid === activeTurnId ? "active" : "errored",
          completed_at: msg.persisted_at,
          completed_at_durable: true,
        });
      }
    }
    if (activeTurnId) {
      const prev = turnsById.get(activeTurnId);
      turnsById.delete(activeTurnId);
      turnsById.set(activeTurnId, {
        ...(prev ?? { turn_id: activeTurnId }),
        turn_id: activeTurnId,
        state: "active",
        ...(typeof turnState?.started_at === "string"
          ? { started_at: turnState.started_at }
          : {}),
        ...(turnState?.has_model_activity === true
          ? { has_model_activity: true }
          : {}),
      });
    }
    const turns: HydratedTurn[] = [...turnsById.values()];
    const replayedToolEnvelopes: ProjectionEnvelopeV2[] = [];
    if (activeTurnId && Array.isArray(turnState?.active_tools)) {
      let synthSeq = 1;
      for (const rawTool of turnState.active_tools) {
        if (
          !isRecord(rawTool) ||
          typeof rawTool.tool_call_id !== "string" ||
          !rawTool.tool_call_id.trim() ||
          typeof rawTool.name !== "string" ||
          !rawTool.name.trim()
        ) {
          continue;
        }
        const toolCallId = rawTool.tool_call_id;
        replayedToolEnvelopes.push({
          session_id: sessionId,
          thread_id: activeTurnId,
          seq: synthSeq++,
          turn_id: activeTurnId,
          payload: {
            type: "tool_start",
            data: {
              tool_call_id: toolCallId,
              name: rawTool.name,
              ...(typeof rawTool.arguments_preview === "string"
                ? { arguments_preview: rawTool.arguments_preview }
                : {}),
            },
          },
        });
        if (
          rawTool.status === "running" &&
          typeof rawTool.latest_progress === "string" &&
          rawTool.latest_progress.length > 0
        ) {
          replayedToolEnvelopes.push({
            session_id: sessionId,
            thread_id: activeTurnId,
            seq: synthSeq++,
            turn_id: activeTurnId,
            payload: {
              type: "tool_progress",
              data: {
                tool_call_id: toolCallId,
                message: rawTool.latest_progress,
              },
            },
          });
        } else if (
          rawTool.status === "complete" ||
          rawTool.status === "error"
        ) {
          replayedToolEnvelopes.push({
            session_id: sessionId,
            thread_id: activeTurnId,
            seq: synthSeq++,
            turn_id: activeTurnId,
            payload: {
              type: "tool_end",
              data: {
                tool_call_id: toolCallId,
                status: rawTool.status,
                ...(typeof rawTool.output_preview === "string"
                  ? { output_preview: rawTool.output_preview }
                  : {}),
              },
            },
          });
        }
      }
    }
    const pendingApprovals = Array.isArray(turnState?.pending_approvals)
      ? turnState.pending_approvals.map(
          (entry) =>
            normalizeSlimApprovalPayload(entry, { session_id: sessionId }) ??
            entry,
        )
      : [];
    const pendingQuestions = Array.isArray(turnState?.pending_questions)
      ? turnState.pending_questions.map(
          (entry) =>
            normalizeSlimUserQuestionPayload(entry, {
              session_id: sessionId,
            }) ?? entry,
        )
      : [];
    return {
      session_id: sessionId,
      message_count: isNonNegativeInteger(value.session.message_count)
        ? value.session.message_count
        : rawMessages.length,
      cursor: {
        stream: sessionId,
        seq: messages.length,
      },
      messages,
      turns,
      ...(replayedToolEnvelopes.length
        ? { replayed_tool_envelopes: replayedToolEnvelopes }
        : {}),
      pending_approvals: pendingApprovals,
      pending_questions: pendingQuestions,
    };
  }
  if (typeof value.session_id !== "string") return null;
  const sessionId = value.session_id;
  const cursor = parseUiCursor(value.cursor);
  if (!cursor) return null;

  // An oversized frame comes with the middle of its largest array replaced by
  // one omission marker. Read around it instead of rejecting the session.
  const shortenedMessages = withoutOmission(value.messages);
  const messages = parseOptionalArray(
    shortenedMessages.items,
    parseHydratedMessage,
  );
  const turns = parseOptionalArray(
    withoutOmission(value.turns).items,
    parseHydratedTurn,
  );
  const fileMutations = parseHydratedFileMutations(
    withoutOmission(value.file_mutations).items,
  );
  const replayedEnvelopes = parseOptionalArray(
    withoutOmission(value.replayed_envelopes).items,
    (entry) => parseHydratedEnvelope(entry, sessionId),
  );
  const replayedToolEnvelopes = parseOptionalArray(
    withoutOmission(value.replayed_tool_envelopes).items,
    (entry) => parseHydratedEnvelope(entry, sessionId),
  );
  // A shortened canonical replay is never complete: use the durable
  // transcript, as when Core sends no replay at all.
  const replayShortened =
    withoutOmission(value.replayed_projection_envelopes).omitted !== null;
  const replayedProjectionEnvelopes = replayShortened
    ? undefined
    : parseOptionalArray(value.replayed_projection_envelopes, (entry) =>
        parseHydratedEnvelope(entry, sessionId),
      );
  const threadSequences = replayShortened
    ? undefined
    : parseThreadSequences(value.projection_thread_sequences);
  const omittedMessages =
    shortenedMessages.omitted && messages
      ? {
          count: shortenedMessages.omitted.count,
          after_seq:
            shortenedMessages.omitted.index > 0
              ? messages[shortenedMessages.omitted.index - 1]!.seq
              : null,
        }
      : undefined;
  if (
    fileMutations === null ||
    messages === null ||
    turns === null ||
    replayedEnvelopes === null ||
    replayedToolEnvelopes === null ||
    replayedProjectionEnvelopes === null ||
    threadSequences === null ||
    // Core supplies these as one atomic snapshot. A partial extension cannot
    // prove which text was retained or where live continuation begins.
    (replayedProjectionEnvelopes === undefined) !==
      (threadSequences === undefined) ||
    (replayedProjectionEnvelopes !== undefined &&
      !validReplayCheckpoint(
        replayedProjectionEnvelopes,
        threadSequences!,
        cursor,
      )) ||
    !isOptionalArray(value.threads) ||
    !isOptionalArray(value.pending_approvals) ||
    !isOptionalArray(value.pending_questions)
  ) {
    return null;
  }

  return {
    session_id: sessionId,
    cursor,
    ...(value.context === undefined ? {} : { context: value.context }),
    ...(value.context_state === undefined
      ? {}
      : { context_state: value.context_state }),
    ...(messages === undefined ? {} : { messages }),
    ...(fileMutations === undefined ? {} : { file_mutations: fileMutations }),
    ...(value.threads === undefined ? {} : { threads: value.threads }),
    ...(turns === undefined ? {} : { turns }),
    ...(value.pending_approvals === undefined
      ? {}
      : { pending_approvals: value.pending_approvals }),
    ...(value.pending_questions === undefined
      ? {}
      : { pending_questions: value.pending_questions }),
    ...(replayedEnvelopes === undefined
      ? {}
      : { replayed_envelopes: replayedEnvelopes }),
    ...(replayedToolEnvelopes === undefined
      ? {}
      : { replayed_tool_envelopes: replayedToolEnvelopes }),
    ...(replayedProjectionEnvelopes === undefined
      ? {}
      : { replayed_projection_envelopes: replayedProjectionEnvelopes }),
    ...(threadSequences === undefined
      ? {}
      : { projection_thread_sequences: threadSequences }),
    ...(omittedMessages ? { omitted_messages: omittedMessages } : {}),
  };
}

/**
 * Paths are whatever a tool wrote, and retained history keeps replaying them:
 * one this build can't read drops that entry, as on the live path, rather than
 * making the Session impossible to open.
 */
function parseHydratedFileMutations(
  value: unknown,
): HydratedFileMutation[] | undefined | null {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return null;
  return value.flatMap((entry) => parseHydratedFileMutation(entry) ?? []);
}

function parseHydratedFileMutation(
  value: unknown,
): HydratedFileMutation | null {
  // Apply the same path, operation and preview-ID rules as live progress.
  const mutation = parseFileMutationNotice({
    jsonrpc: "2.0",
    method: CORE_UI_METHODS.PROGRESS_UPDATED,
    params: { metadata: { file_mutation: value } },
  });
  if (!mutation) return null;
  return {
    path: mutation.path,
    operation: mutation.operation,
    ...(mutation.previewId === null ? {} : { preview_id: mutation.previewId }),
    ...(mutation.bytesWritten === null
      ? {}
      : { bytes_written: mutation.bytesWritten }),
  };
}

function parseHydratedMessage(value: unknown): HydratedMessage | null {
  if (
    !isRecord(value) ||
    typeof value.seq !== "number" ||
    !Number.isSafeInteger(value.seq) ||
    value.seq < 0 ||
    typeof value.role !== "string" ||
    typeof value.content !== "string" ||
    typeof value.persisted_at !== "string"
  ) {
    return null;
  }
  const optionalStrings = [
    "turn_id",
    "thread_id",
    "client_message_id",
    "reasoning_content",
    "message_id",
    "source",
    "tool_call_id",
    "tool_name",
  ] as const;
  if (
    optionalStrings.some(
      (key) => value[key] !== undefined && typeof value[key] !== "string",
    ) ||
    (value.is_error !== undefined && typeof value.is_error !== "boolean") ||
    (value.media !== undefined &&
      (!Array.isArray(value.media) ||
        value.media.some((entry) => typeof entry !== "string")))
  ) {
    return null;
  }
  const usage = parseTurnUsage(value.usage);
  return {
    seq: value.seq,
    role: value.role,
    content: value.content,
    persisted_at: value.persisted_at,
    ...(typeof value.is_error === "boolean"
      ? { is_error: value.is_error }
      : {}),
    media: (value.media as string[] | undefined) ?? [],
    ...(usage ? { usage } : {}),
    ...copyOptionalStrings(value, optionalStrings),
  };
}

function parseTurnUsage(value: unknown): TurnUsageMetrics | undefined {
  if (!isRecord(value)) return undefined;
  const input =
    typeof value.input_tokens === "number" ? value.input_tokens : null;
  const output =
    typeof value.output_tokens === "number" ? value.output_tokens : null;
  const cacheRead =
    typeof value.cache_read_tokens === "number"
      ? value.cache_read_tokens
      : undefined;
  const cacheWrite =
    typeof value.cache_write_tokens === "number"
      ? value.cache_write_tokens
      : undefined;
  const semanticBoundaryId =
    typeof value.semantic_boundary_id === "string" && value.semantic_boundary_id
      ? value.semantic_boundary_id
      : undefined;
  const semanticRestored =
    typeof value.semantic_restored_tokens === "number"
      ? value.semantic_restored_tokens
      : undefined;
  const semanticAnchors =
    typeof value.semantic_anchor_count === "number"
      ? value.semantic_anchor_count
      : undefined;
  const tokPerS =
    typeof value.tok_per_s === "number" && Number.isFinite(value.tok_per_s)
      ? value.tok_per_s
      : undefined;
  if (
    input === null &&
    output === null &&
    cacheRead === undefined &&
    semanticRestored === undefined
  ) {
    return undefined;
  }
  return {
    input_tokens: input ?? 0,
    output_tokens: output ?? 0,
    ...(cacheRead !== undefined ? { cache_read_tokens: cacheRead } : {}),
    ...(cacheWrite !== undefined ? { cache_write_tokens: cacheWrite } : {}),
    ...(semanticBoundaryId !== undefined
      ? { semantic_boundary_id: semanticBoundaryId }
      : {}),
    ...(semanticRestored !== undefined
      ? { semantic_restored_tokens: semanticRestored }
      : {}),
    ...(semanticAnchors !== undefined
      ? { semantic_anchor_count: semanticAnchors }
      : {}),
    ...(tokPerS !== undefined ? { tok_per_s: tokPerS } : {}),
  };
}

export function parseImGroupSender(value: unknown): ImGroupSender | null {
  if (
    !isRecord(value) ||
    (value.platform !== "telegram" && value.platform !== "feishu") ||
    typeof value.sender_id !== "string" ||
    !value.sender_id.trim()
  )
    return null;
  return {
    platform: value.platform,
    sender_id: value.sender_id,
    ...(typeof value.display_label === "string" && value.display_label.trim()
      ? { display_label: value.display_label }
      : {}),
  };
}

function parseHydratedTurn(value: unknown): HydratedTurn | null {
  if (
    !isRecord(value) ||
    typeof value.turn_id !== "string" ||
    typeof value.state !== "string"
  ) {
    return null;
  }
  const optionalStrings = ["started_at", "completed_at", "thread_id"] as const;
  const durable = value.completed_at_durable;
  if (
    optionalStrings.some(
      (key) => value[key] !== undefined && typeof value[key] !== "string",
    ) ||
    (durable !== undefined && durable !== null && typeof durable !== "boolean")
  ) {
    return null;
  }
  const sender = parseImGroupSender(value.im_sender);
  return {
    turn_id: value.turn_id,
    state: value.state,
    ...copyOptionalStrings(value, optionalStrings),
    ...(typeof durable === "boolean" ? { completed_at_durable: durable } : {}),
    ...(sender ? { im_sender: sender } : {}),
  };
}

function parseHydratedEnvelope(
  value: unknown,
  sessionId: string,
): ProjectionEnvelopeV2 | null {
  if (
    !isRecord(value) ||
    (value.session_id !== undefined && value.session_id !== sessionId)
  )
    return null;
  return parseProjectionEnvelope({ ...value, session_id: sessionId });
}

function parseThreadSequences(
  value: unknown,
): Record<string, number> | undefined | null {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return null;
  const entries = Object.entries(value);
  if (
    entries.some(
      ([thread, seq]) => !thread.trim() || !isNonNegativeInteger(seq),
    )
  )
    return null;
  return Object.fromEntries(entries) as Record<string, number>;
}

function validReplayCheckpoint(
  replay: ProjectionEnvelopeV2[],
  checkpoints: Record<string, number>,
  cursor: NonNullable<SessionHydrateResult["cursor"]>,
): boolean {
  const seen = new Set<string>();
  return replay.every((event) => {
    const key = JSON.stringify([event.thread_id, event.seq]);
    if (seen.has(key)) return false;
    seen.add(key);
    const checkpoint = Object.hasOwn(checkpoints, event.thread_id)
      ? checkpoints[event.thread_id]
      : undefined;
    return (
      checkpoint !== undefined &&
      event.seq <= checkpoint &&
      (!event.cursor ||
        (event.cursor.stream === cursor.stream &&
          event.cursor.seq <= cursor.seq))
    );
  });
}

/**
 * Core's bounded-preview marker, `{__octos_preview_omitted__: {count,
 * head_kept, tail_kept}}`: removed, with how many rows it stands for and where
 * it was. Arrays without one come back unchanged.
 */
function withoutOmission(value: unknown): {
  items: unknown;
  omitted: { count: number; index: number } | null;
} {
  if (!Array.isArray(value)) return { items: value, omitted: null };
  let omitted: { count: number; index: number } | null = null;
  const items = value.filter((entry, index) => {
    const marker = isRecord(entry) ? entry.__octos_preview_omitted__ : null;
    if (
      !isRecord(marker) ||
      !isNonNegativeInteger(marker.count) ||
      marker.head_kept === undefined ||
      marker.tail_kept === undefined
    )
      return true;
    omitted = {
      count: (omitted?.count ?? 0) + marker.count,
      index: omitted?.index ?? index,
    };
    return false;
  });
  return { items, omitted };
}

function parseOptionalArray<T>(
  value: unknown,
  parse: (entry: unknown) => T | null,
): T[] | undefined | null {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return null;
  const parsed = value.map(parse);
  return parsed.some((entry) => entry === null) ? null : (parsed as T[]);
}

function isOptionalArray(value: unknown): value is unknown[] | undefined {
  return value === undefined || Array.isArray(value);
}

export { parseReplayLossyEvent } from "./replay-events.ts";
