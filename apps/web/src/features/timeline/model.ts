import {
  CORE_UI_METHODS,
  isRecord,
  parseCitationList,
  parseProjectionEnvelope,
  type CitationRef,
  type RpcNotification,
  type SessionHydrateResult,
  type TurnMedia,
} from "@octos-org/octospace-client/protocol";
import {
  addSystemMessage,
  hasTerminal,
  nextNoticeId,
  upsert,
  type TimelineEntry,
  type TimelineKind,
  type TimelineStatus,
  type TimelineTurnUsage,
} from "./entry-model.ts";
import { structuredWritePath, writtenArtifactPath } from "./artifact-tools.ts";

// The entry shape and the shell-side reducers live in `entry-model.ts` so the
// app shell can write a system notice without loading the transcript fold.
export { addSystemMessage, terminalTurnId } from "./entry-model.ts";
export type { TimelineEntry } from "./entry-model.ts";

export interface HydratedAssistantIdentity {
  messageId: string;
  turnId: string;
  segmentId: string;
}

export interface HydratedTimelineIdentityOptions {
  previous?: readonly TimelineEntry[];
  assistantIdentities?: readonly HydratedAssistantIdentity[];
}

function hydratedMessageTurn(result: SessionHydrateResult) {
  // rc.9 transcript rows carry a thread_id but usually no turn_id. Only a
  // unique server-provided mapping can supply the missing turn identity.
  const turnByThread = new Map<string, string | null>();
  for (const turn of [
    ...(result.turns ?? []),
    ...(result.replayed_projection_envelopes ?? []),
    ...(result.replayed_tool_envelopes ?? []),
    ...(result.replayed_envelopes ?? []),
  ]) {
    if (!turn.thread_id || !turn.turn_id) continue;
    const existing = turnByThread.get(turn.thread_id);
    turnByThread.set(
      turn.thread_id,
      existing === undefined || existing === turn.turn_id ? turn.turn_id : null,
    );
  }
  return (message: {
    turn_id?: string | undefined;
    thread_id?: string | undefined;
  }): string | undefined =>
    message.turn_id ??
    (message.thread_id
      ? (turnByThread.get(message.thread_id) ?? undefined)
      : undefined);
}

export function savedToolOutput(
  result: SessionHydrateResult,
  turnId: string,
  entryId: string,
): string | undefined {
  const messageTurnId = hydratedMessageTurn(result);
  const matches = result.messages?.filter(
    (message) =>
      message.role === "tool" &&
      messageTurnId(message) === turnId &&
      message.tool_call_id &&
      toolEntryId(turnId, message.tool_call_id) === entryId,
  );
  return matches?.length === 1 ? matches[0]?.content : undefined;
}

export function timelineFromHydrate(
  result: SessionHydrateResult,
  identities: HydratedTimelineIdentityOptions = {},
): TimelineEntry[] {
  let entries: TimelineEntry[] = [];
  const messageTurnId = hydratedMessageTurn(result);
  const positions = new Map<string, number>();
  const hydrateEntry = (entry: TimelineEntry) => {
    const index = positions.get(entry.id);
    if (index === undefined) {
      positions.set(entry.id, entries.length);
      entries.push(entry);
    } else entries[index] = entry;
  };
  const userInputsByTurn = new Map<string, number>();
  const lifecycle = new Map(
    result.turns?.map(({ turn_id, state }) => [turn_id, state]),
  );
  const previousTools = new Map(
    (identities.previous ?? [])
      .filter((entry) => entry.kind === "tool")
      .map((entry) => [entry.id, entry]),
  );
  const toolResultsByCall = new Map<string, number>();
  for (const message of result.messages ?? []) {
    const turnId = messageTurnId(message);
    if (
      message.role.toLowerCase() === "tool" &&
      turnId &&
      message.tool_call_id
    ) {
      const id = toolEntryId(turnId, message.tool_call_id);
      toolResultsByCall.set(id, (toolResultsByCall.get(id) ?? 0) + 1);
    }
    if (message.role.toLowerCase() === "user" && turnId !== undefined)
      userInputsByTurn.set(turnId, (userInputsByTurn.get(turnId) ?? 0) + 1);
  }
  // Core left out the middle of an oversized history: say so where it is.
  const omitted = result.omitted_messages;
  let gapShown = !omitted;
  const showGap = () => {
    gapShown = true;
    hydrateEntry({
      id: "hydrate:omitted-messages",
      kind: "system",
      title: "Part of this session is not shown",
      body: "This session is too long for the server to send in one piece, so it left out messages from the middle. Its start and its newest messages are here.",
      status: "info",
    });
  };
  for (const message of [...(result.messages ?? [])].sort(
    (left, right) => left.seq - right.seq,
  )) {
    if (
      !gapShown &&
      (omitted!.after_seq === null || message.seq > omitted!.after_seq)
    )
      showGap();
    const turnId = messageTurnId(message);
    const stableId =
      message.message_id ??
      message.client_message_id ??
      `${message.thread_id ?? "session"}:${message.seq}`;
    if (message.reasoning_content) {
      hydrateEntry({
        id: `reasoning:${stableId}`,
        kind: "reasoning",
        title: "Reasoning",
        body: message.reasoning_content,
        status: "complete",
        ...(turnId ? { turnId } : {}),
      });
    }
    const role = message.role.toLowerCase();
    if (role === "tool") {
      const callId =
        turnId && message.tool_call_id
          ? toolEntryId(turnId, message.tool_call_id)
          : undefined;
      const id =
        callId && toolResultsByCall.get(callId) === 1
          ? callId
          : `hydrated:${stableId}`;
      const previous = id === callId ? previousTools.get(id) : undefined;
      hydrateEntry({
        id,
        kind: "tool",
        title: message.tool_name ?? previous?.title ?? "Tool output",
        toolArguments: previous?.toolArguments,
        body: appendMedia(message.content, message.media),
        ...hydratedToolOutcome(message.is_error, previous),
        ...(turnId ? { turnId } : {}),
        ...(message.message_id ? { messageId: message.message_id } : {}),
        durableToolOutput: true,
        toolSettled: true,
      });
      continue;
    }
    // A turn can contain several persisted user inputs (turn/steer). Turn
    // identity associates their activity; it is not a unique message key.
    // Only a turn's SOLE persisted prompt is unambiguous: it takes the
    // canonical `user:<turn>` key so its optimistic row and replayed
    // user_message echo reconcile onto it exactly once. Several inputs for
    // one turn keep their own message identity and are never collapsed.
    const soleUserOfTurn =
      role === "user" &&
      turnId !== undefined &&
      userInputsByTurn.get(turnId) === 1;
    const turnUsage =
      role === "assistant" && message.usage
        ? projectionUsageParts(message.usage)
        : undefined;
    const isErrorRow = role === "error";
    // Slim hydrate reports the active turn separately and persists failures as
    // error messages. Keep one terminal at its actual position in the transcript.
    if (isErrorRow && turnId && !lifecycle.has(turnId)) {
      const stopped = /^\[(cancelled|canceled|interrupted)\]/i.test(
        message.content,
      );
      const outcome = stopped ? "interrupted" : "errored";
      hydrateEntry({
        id: `terminal:${turnId}`,
        kind: "system",
        title: stopped ? "Turn stopped" : "Turn failed",
        body: appendMedia(message.content, message.media),
        status: stopped ? "info" : "error",
        latestTurnOutcome: outcome,
        turnId,
        ...(message.message_id ? { messageId: message.message_id } : {}),
      });
      lifecycle.set(turnId, outcome);
      continue;
    }
    hydrateEntry({
      id: soleUserOfTurn ? `user:${turnId}` : `hydrated:${stableId}`,
      kind:
        role === "user"
          ? "user"
          : role === "assistant"
            ? "assistant"
            : "system",
      title:
        role === "user"
          ? "You"
          : role === "assistant"
            ? message.source === "background"
              ? "Background agent"
              : "Octos"
            : isErrorRow
              ? "Turn failed"
              : message.role,
      ...(role === "user" || role === "assistant" || isErrorRow
        ? {}
        : { serverTitle: true as const }),
      ...(message.unavailable_media?.length
        ? { unavailableMedia: message.unavailable_media }
        : {}),
      ...(message.citations?.length ? { citations: message.citations } : {}),
      ...(turnUsage ? { turnUsage } : {}),
      // Chat rows carry attachments; system rows keep paths in their text.
      ...(role === "user" || role === "assistant"
        ? { body: message.content, ...withMedia(message.media) }
        : { body: appendMedia(message.content, message.media) }),
      status: isErrorRow ? "error" : "complete",
      ...(turnId ? { turnId } : {}),
      ...(message.message_id ? { messageId: message.message_id } : {}),
    });
  }
  if (!gapShown) showGap();

  // Hydrate prose is authoritative. Retain only a one-to-one, explicitly
  // witnessed message/turn/segment relationship; never correlate by text.
  const claims = [
    ...(identities.previous ?? []).flatMap((entry) =>
      entry.kind === "assistant" &&
      entry.messageId &&
      entry.turnId &&
      entry.streamId?.startsWith(`assistant:${entry.turnId}:`)
        ? [
            {
              messageId: entry.messageId,
              turnId: entry.turnId,
              streamId: entry.streamId,
            },
          ]
        : [],
    ),
    ...(identities.assistantIdentities ?? []).map((identity) => ({
      ...identity,
      streamId: `assistant:${identity.turnId}:${identity.segmentId}`,
    })),
  ];
  const messageCounts = new Map<string, number>();
  for (const message of result.messages ?? []) {
    if (message.message_id)
      messageCounts.set(
        message.message_id,
        (messageCounts.get(message.message_id) ?? 0) + 1,
      );
  }
  const byMessage = new Map<string, Set<string>>();
  const byStream = new Map<string, Set<string>>();
  for (const claim of claims) {
    const messages = byMessage.get(claim.messageId) ?? new Set<string>();
    messages.add(JSON.stringify([claim.turnId, claim.streamId]));
    byMessage.set(claim.messageId, messages);
    const streams = byStream.get(claim.streamId) ?? new Set<string>();
    streams.add(claim.messageId);
    byStream.set(claim.streamId, streams);
  }
  for (const claim of claims) {
    if (
      messageCounts.get(claim.messageId) !== 1 ||
      byMessage.get(claim.messageId)?.size !== 1 ||
      byStream.get(claim.streamId)?.size !== 1
    )
      continue;
    entries = entries.map((entry) =>
      entry.kind === "assistant" &&
      entry.messageId === claim.messageId &&
      entry.turnId === claim.turnId
        ? { ...entry, streamId: claim.streamId }
        : entry,
    );
  }

  const replayed = [
    ...new Map(
      [
        ...(result.replayed_projection_envelopes ?? []).filter((event) =>
          [
            "tool_start",
            "tool_progress",
            "tool_end",
            "file_attached",
            "background/spawn_complete",
          ].includes(event.payload.type),
        ),
        ...(result.replayed_tool_envelopes ?? []),
        ...(result.replayed_envelopes ?? []),
      ].map((event) => [JSON.stringify([event.thread_id, event.seq]), event]),
    ).values(),
  ].sort(
    (left, right) =>
      (left.cursor?.seq ?? left.seq) - (right.cursor?.seq ?? right.seq),
  );
  for (const envelope of replayed) {
    entries = foldNotification(entries, {
      jsonrpc: "2.0",
      method: CORE_UI_METHODS.PROJECTION_ENVELOPE,
      params: envelope,
    });
  }
  entries = orderHydratedTools(entries, replayed);
  if (previousTools.size) {
    entries = entries.map((entry) => {
      const artifactPath = previousTools.get(entry.id)?.artifactPath;
      return artifactPath && !entry.artifactPath
        ? { ...entry, artifactPath }
        : entry;
    });
  }
  const previousAttachmentSizes = new Map<string, number>();
  for (const entry of identities.previous ?? []) {
    for (const [path, sizeBytes] of Object.entries(
      entry.attachmentSizes ?? {},
    )) {
      previousAttachmentSizes.set(path, sizeBytes);
    }
  }
  if (previousAttachmentSizes.size) {
    entries = entries.map((entry) => {
      const retained = Object.fromEntries(
        (entry.media ?? []).flatMap((path) => {
          const sizeBytes = previousAttachmentSizes.get(path);
          return sizeBytes === undefined ? [] : [[path, sizeBytes] as const];
        }),
      );
      return Object.keys(retained).length
        ? {
            ...entry,
            attachmentSizes: { ...retained, ...entry.attachmentSizes },
          }
        : entry;
    });
  }
  const terminalTurns = new Map(
    [...lifecycle].filter(([, state]) =>
      ["completed", "errored", "interrupted"].includes(state),
    ),
  );
  const runningTurns = new Set(
    entries
      .filter((entry) => entry.status === "running")
      .map((entry) => entry.turnId),
  );
  for (const turnId of runningTurns) {
    const outcome = turnId ? terminalTurns.get(turnId) : undefined;
    if (turnId && outcome) {
      entries = sweepTurnStreamtails(entries, turnId, outcome);
    }
  }
  // A cold rc.9 reload can contain a terminal turn with no persisted message.
  // Render that server truth instead of returning an empty, apparently unused
  // conversation. This does not claim that attached execution survived reload.
  const turnOrder = new Map(
    (result.turns ?? []).map((turn, index) => [turn.turn_id, index]),
  );
  for (const [turnId, outcome] of terminalTurns) {
    if (
      outcome !== "completed" &&
      !entries.some((entry) => entry.id === `terminal:${turnId}`)
    ) {
      const lastTurnIndex = entries.findLastIndex(
        (entry) => entry.turnId === turnId,
      );
      entries = settleTimelineTurn(
        entries,
        turnId,
        outcome,
        outcome === "interrupted"
          ? "This turn was stopped before it completed."
          : "This turn failed before it completed.",
      );
      const nextTurnIndex = entries.findIndex(
        (entry, index) =>
          index > lastTurnIndex &&
          entry.turnId &&
          (turnOrder.get(entry.turnId) ?? -1) > turnOrder.get(turnId)!,
      );
      if (nextTurnIndex >= 0) {
        entries.splice(nextTurnIndex, 0, entries.pop()!);
      }
    }
  }
  entries = entries.map((entry) => {
    const outcome = entry.turnId ? terminalTurns.get(entry.turnId) : undefined;
    return outcome
      ? {
          ...entry,
          turnSettled: true,
          textTerminal: outcome as NonNullable<TimelineEntry["textTerminal"]>,
        }
      : entry;
  });
  for (const failover of result.router_failovers ?? [])
    if (isRecord(failover)) entries = withFailover(entries, failover);
  return withHydratedTurnTiming(
    withoutHydratedTiming(withHydratedTurnOutcome(entries, result)),
    result,
  );
}

/**
 * The model-switch line of a `router/failover` (live or from hydrate), right
 * after its turn's input. One row per turn; a later switch updates it. An
 * event without `turn_id` (older Core) belongs to the latest turn.
 */
function withFailover(
  entries: readonly TimelineEntry[],
  params: Record<string, unknown>,
): TimelineEntry[] {
  const turnId =
    typeof params.turn_id === "string" && params.turn_id
      ? params.turn_id
      : entries.findLast((entry) => entry.turnId)?.turnId;
  const from = providerModel(stringOf(params.from_provider));
  const to = providerModel(stringOf(params.to_provider));
  if (!turnId || !to) return entries.slice();
  const row: TimelineEntry = {
    id: `failover:${turnId}`,
    kind: "system",
    title: "Switched to the fallback model",
    body: `${from || "?"} → ${to}: ${failoverReason(stringOf(params.reason))}`,
    status: "info",
    turnId,
  };
  if (entries.some((entry) => entry.id === row.id)) return upsert(entries, row);
  const input = entries.findLastIndex(
    (entry) => entry.turnId === turnId && entry.kind === "user",
  );
  if (input < 0) return [...entries, row];
  return [...entries.slice(0, input + 1), row, ...entries.slice(input + 1)];
}

export function withHydratedTurnOutcome(
  entries: TimelineEntry[],
  hydrated: SessionHydrateResult,
): TimelineEntry[] {
  // Core returns turns in lifecycle order; message sequence alone is not enough.
  const latest = hydrated.turns?.at(-1);
  if (!latest) return entries;
  const terminal = ["completed", "errored", "interrupted"].includes(
    latest.state,
  );
  return entries.map((entry) => {
    // A terminal entry's latestTurnOutcome is its OWN turn's settle outcome
    // (the summary reads it to say "stopped" vs "failed"); stripping it from
    // every turn but the latest rewrote an earlier user-stopped turn as
    // failed after a reload. Only non-terminal rows carry the stale marker.
    const { latestTurnOutcome: _previous, ...stripped } = entry;
    const base = entry.id.startsWith("terminal:") ? entry : stripped;
    return {
      ...base,
      ...(terminal && entry.turnId === latest.turn_id
        ? { latestTurnOutcome: latest.state }
        : {}),
    };
  });
}

/** Hydration has no reliable per-entry wall clock; never invent a zero duration. */
export function withoutHydratedTiming(
  entries: readonly TimelineEntry[],
): TimelineEntry[] {
  return entries.map(
    ({ startedAtMs: _startedAtMs, endedAtMs: _endedAtMs, ...entry }) => entry,
  );
}

/** Keep durable turn timing separate from per-tool presentation timestamps. */
export function withHydratedTurnTiming(
  entries: readonly TimelineEntry[],
  hydrated: SessionHydrateResult,
): TimelineEntry[] {
  const timing = new Map(
    (hydrated.turns ?? []).map((turn) => [turn.turn_id, turn] as const),
  );
  return entries.map((entry) => {
    const turn = entry.turnId ? timing.get(entry.turnId) : undefined;
    if (!turn) return entry;
    const startedAtMs = turn.started_at ? Date.parse(turn.started_at) : NaN;
    const endedAtMs =
      turn.completed_at_durable === true && turn.completed_at
        ? Date.parse(turn.completed_at)
        : NaN;
    return {
      ...entry,
      ...(entry.kind === "user" && turn.im_sender
        ? { title: turn.im_sender.display_label ?? turn.im_sender.sender_id }
        : {}),
      ...(Number.isFinite(startedAtMs) ? { turnStartedAtMs: startedAtMs } : {}),
      ...(Number.isFinite(endedAtMs) ? { turnEndedAtMs: endedAtMs } : {}),
      ...(turn.has_model_activity === true
        ? { turnHasModelActivity: true }
        : {}),
    };
  });
}

/** Activity is about what is happening now, not whether a turn ever used a tool. */
export function addOptimisticUser(
  entries: readonly TimelineEntry[],
  turnId: string,
  text: string,
  media: readonly TurnMedia[] = [],
): TimelineEntry[] {
  return upsertUser(entries, {
    id: `user:${turnId}`,
    kind: "user",
    title: "You",
    body: text,
    status: "complete",
    turnId,
    ...(media.length
      ? {
          submittedMedia: media,
          media: media.map((item) => item.path),
          attachmentSizes: Object.fromEntries(
            media.map((item) => [item.path, item.size_bytes]),
          ),
        }
      : {}),
  });
}

export function foldNotification(
  entries: readonly TimelineEntry[],
  notification: RpcNotification,
): TimelineEntry[] {
  if (notification.method === CORE_UI_METHODS.PROJECTION_ENVELOPE) {
    const envelope = parseProjectionEnvelope(notification.params);
    if (!envelope) {
      return addSystemMessage(
        entries,
        nextNoticeId(entries, "invalid-projection"),
        "Protocol frame rejected",
        "projection/envelope did not match the negotiated v2 shape.",
        "error",
      );
    }
    if (
      envelope.payload.type === "user_message" &&
      isRecord(envelope.payload.data)
    ) {
      return upsertCanonicalUser(
        entries,
        envelope.turn_id,
        canonicalUserId(envelope.thread_id, envelope.seq),
        textOf(envelope.payload.data),
        envelope.payload.data.files,
      );
    }
    const folded = foldProjection(
      entries,
      envelope.turn_id,
      envelope.payload.type,
      envelope.payload.data,
    );
    // Sequence 1 must be the input on this same thread. A terminal by itself
    // (e.g. compacted hydrate) cannot establish that no tool ran.
    if (
      envelope.payload.type === "turn_terminal" &&
      envelope.seq === 2 &&
      entries.some(
        (entry) =>
          entry.turnId === envelope.turn_id &&
          entry.streamId === canonicalUserId(envelope.thread_id, 1),
      )
    ) {
      return folded.map((entry) =>
        entry.id === `terminal:${envelope.turn_id}` &&
        entry.latestTurnOutcome !== "completed"
          ? { ...entry, failedBeforeWork: true }
          : entry,
      );
    }
    return folded;
  }

  const params = notification.params;
  if (!isRecord(params)) return entries.slice();
  const turnId =
    typeof params.turn_id === "string" ? params.turn_id : "unscoped";

  if (
    hasTerminal(entries, turnId) &&
    [
      CORE_UI_METHODS.MESSAGE_DELTA,
      CORE_UI_METHODS.MESSAGE_REASONING_DELTA,
    ].some((method) => method === notification.method)
  ) {
    return entries.slice();
  }

  switch (notification.method) {
    case "turn/follow_up_applied":
    case "turn/steer_applied": {
      if (
        turnId === "unscoped" ||
        typeof params.text !== "string" ||
        !params.text.trim()
      )
        return entries.slice();
      const id = nextNoticeId(entries, `steered:${turnId}`);
      // Keep the visible reply before the new instruction. The next deltas
      // must start fresh rows, even though the turn identity stays the same.
      const previous = entries.flatMap((entry): TimelineEntry[] => {
        if (
          entry.id !== `assistant:${turnId}` &&
          entry.id !== `reasoning:${turnId}`
        )
          return [entry];
        if (!entry.body.trim() && !entry.media?.length) return [];
        return [{ ...entry, id: `${entry.id}:${id}`, status: "complete" }];
      });
      return [
        ...previous,
        {
          id,
          kind: "user",
          title: "You",
          body: params.text,
          status: "complete",
          turnId,
        },
      ];
    }
    case CORE_UI_METHODS.MESSAGE_DELTA:
      return appendText(
        settleReasoning(entries, turnId),
        `assistant:${turnId}`,
        "assistant",
        "Octos",
        params.text,
        turnId,
      );
    case CORE_UI_METHODS.MESSAGE_REASONING_DELTA:
      return appendText(
        entries,
        `reasoning:${turnId}`,
        "reasoning",
        "Reasoning",
        params.text,
        turnId,
      );
    case CORE_UI_METHODS.TOOL_STARTED: {
      const toolName = stringOf(params.tool_name, "Tool");
      const artifactPath = writtenArtifactPath(
        toolName,
        pretty(params.arguments),
      );
      return startTool(settleReasoning(entries, turnId), {
        id: toolEntryId(turnId, params.tool_call_id),
        kind: "tool",
        title: toolName,
        body: pretty(params.arguments),
        status: "running",
        turnId,
        startedAtMs: Date.now(),
        ...(artifactPath ? { artifactPath } : {}),
      });
    }
    case CORE_UI_METHODS.TOOL_PROGRESS:
      return progressTool(entries, turnId, params.tool_call_id, {
        body: typeof params.message === "string" ? params.message : undefined,
      });
    case CORE_UI_METHODS.TOOL_COMPLETED:
      return completeTool(entries, turnId, params.tool_call_id, {
        ...(typeof params.output_preview === "string"
          ? { body: params.output_preview }
          : {}),
        status: params.success === false ? "error" : "complete",
        statusLabel: params.success === false ? "Failed" : "Done",
        failure: params.success === false ? params.output_preview : undefined,
      });
    case CORE_UI_METHODS.TURN_COMPLETED: {
      const citations = parseCitationList(params.citations);
      const media = mediaOf(params.media);
      let next = citations.length
        ? attachTurnCitations(entries, turnId, citations)
        : entries;
      if (media.length) next = attachTurnMedia(next, turnId, media);
      return settleTimelineTurn(
        next,
        turnId,
        "completed",
        usageText(params),
        legacyUsageParts(params),
      );
    }
    case CORE_UI_METHODS.TURN_ERROR:
      return settleTimelineTurn(
        entries,
        turnId,
        params.code === "interrupted" ? "interrupted" : "errored",
        stringOf(params.message, "Unknown server error"),
        undefined,
        stringOf(params.code),
      );
    case CORE_UI_METHODS.TURN_STARTED: {
      // The server's turn-start stamp — the same instant hydrate reports as
      // `started_at`. Live duration must include queueing and the wait for the
      // first token, not restart at the first timed step; settleTimelineTurn
      // already prefers this turn-scoped stamp over per-step times, and keeps
      // durable hydrated values ahead of it. Older cores without a timestamp
      // keep the previous first-step fallback instead of inventing a start.
      const turnStartedAtMs =
        typeof params.timestamp === "string"
          ? Date.parse(params.timestamp)
          : NaN;
      if (!Number.isFinite(turnStartedAtMs)) return entries.slice();
      return entries.map((entry) =>
        entry.turnId === turnId && entry.turnStartedAtMs === undefined
          ? { ...entry, turnStartedAtMs }
          : entry,
      );
    }
    case CORE_UI_METHODS.FILE_ATTACHED: {
      const filePath = stringOf(params.handle ?? params.path, "");
      const fileName =
        stringOf(params.filename, "") ||
        filePath.split("/").pop() ||
        filePath ||
        "unknown";
      return upsert(entries, {
        id: `file-attached:${turnId}:${filePath || fileName}`,
        kind: "system",
        title: "File attached",
        ...(filePath ? { deliveredPath: filePath } : {}),
        body: fileName,
        status: "info",
        turnId,
      });
    }
    case CORE_UI_METHODS.ROUTER_FAILOVER:
      return withFailover(entries, params);
    case CORE_UI_METHODS.WARNING:
      return addSystemMessage(
        entries,
        nextNoticeId(entries, CORE_UI_METHODS.WARNING),
        stringOf(params.code, "Warning"),
        stringOf(params.message, "The server reported a warning."),
        "error",
      );

    default:
      return entries.slice();
  }
}

/** The turn a notification carries activity for, regardless of method. */
export function notificationTurnId(
  notification: RpcNotification,
): string | null {
  if (notification.method === CORE_UI_METHODS.PROJECTION_ENVELOPE) {
    return parseProjectionEnvelope(notification.params)?.turn_id ?? null;
  }
  return isRecord(notification.params) &&
    typeof notification.params.turn_id === "string"
    ? notification.params.turn_id
    : null;
}

export function terminalTurnOutcome(
  notification: RpcNotification,
): "completed" | "failed" | null {
  if (notification.method === CORE_UI_METHODS.TURN_COMPLETED) {
    return "completed";
  }
  if (notification.method === CORE_UI_METHODS.TURN_ERROR) return "failed";
  if (notification.method !== CORE_UI_METHODS.PROJECTION_ENVELOPE) return null;
  const envelope = parseProjectionEnvelope(notification.params);
  if (
    envelope?.payload.type !== "turn_terminal" ||
    !isRecord(envelope.payload.data)
  ) {
    return null;
  }
  return envelope.payload.data.outcome === "completed" ? "completed" : "failed";
}

function foldProjection(
  entries: readonly TimelineEntry[],
  turnId: string,
  type: string,
  data: unknown,
): TimelineEntry[] {
  if (!isRecord(data)) return entries.slice();
  // Persistence/terminal can overtake foreground text. Core deliberately
  // continues forwarding spawned tool activity after the foreground terminal.
  if (
    hasTerminal(entries, turnId) &&
    ["assistant_delta", "reasoning_delta"].includes(type)
  ) {
    return entries.slice();
  }
  switch (type) {
    case "assistant_delta":
      return appendText(
        settleReasoning(entries, turnId),
        `assistant:${turnId}:${stringOf(data.assistant_segment_id, "default")}`,
        "assistant",
        "Octos",
        data.text,
        turnId,
      );
    case "assistant_persisted": {
      const meta = isRecord(data.meta) ? data.meta : undefined;
      const messageId =
        meta && typeof meta.message_id === "string"
          ? meta.message_id
          : undefined;
      const hydrated = messageId
        ? entries.find((entry) => entry.messageId === messageId)
        : undefined;
      const streamId = `assistant:${turnId}:${stringOf(data.assistant_segment_id, "default")}`;
      return upsert(settleReasoning(entries, turnId), {
        id: hydrated?.id ?? streamId,
        kind: "assistant",
        title: "Octos",
        body: textOf(data),
        ...withMedia(mediaOf(meta?.media)),
        status: "complete",
        turnId,
        streamId,
        ...(hasTerminal(entries, turnId) ? { turnSettled: true } : {}),
        ...(messageId ? { messageId } : {}),
      });
    }
    case "reasoning_delta":
      return appendText(
        entries,
        `reasoning:${turnId}:${reasoningSegment(entries, turnId)}`,
        "reasoning",
        "Reasoning",
        data.text,
        turnId,
      );
    case "tool_start": {
      // A tool call ends the current reasoning segment: settle any running
      // reasoning entry so it doesn't keep a stale "running" badge.
      const settled = settleReasoning(entries, turnId);
      const toolName = stringOf(data.name, "Tool");
      const argumentsJson = stringOf(data.arguments_preview);
      // Replay must use Core's bounded, redacted structured field. Older Core
      // versions omit it: do not resurrect truncated-argument path guessing.
      const artifactPath = structuredWritePath(toolName, data.write_path);
      return startTool(settled, {
        id: toolEntryId(turnId, data.tool_call_id),
        kind: "tool",
        title: toolName,
        body: argumentsJson,
        status: "running",
        turnId,
        startedAtMs: Date.now(),
        ...(artifactPath ? { artifactPath } : {}),
      });
    }
    case "tool_progress":
      return progressTool(entries, turnId, data.tool_call_id, {
        body: typeof data.message === "string" ? data.message : "",
      });
    case "tool_end": {
      const raw = stringOf(data.output_preview ?? data.error ?? data.reason);
      return completeTool(entries, turnId, data.tool_call_id, {
        body: raw,
        failure:
          data.status === "error"
            ? (data.error ?? data.output_preview)
            : undefined,
        status:
          data.status === "complete"
            ? "complete"
            : data.status === "skipped"
              ? "info"
              : "error",
        statusLabel:
          data.status === "skipped"
            ? "Skipped"
            : data.status === "aborted"
              ? "Stopped"
              : data.status === "complete"
                ? "Done"
                : "Failed",
      });
    }
    case "turn_terminal": {
      return settleTimelineTurn(
        entries,
        turnId,
        stringOf(data.outcome, "errored"),
        terminalErrorText(data.error),
        projectionUsageParts(data.token_usage),
        isRecord(data.error) ? stringOf(data.error.code) : undefined,
      );
    }
    case "background/spawn_complete": {
      const parentTurnId = stringOf(data.parent_turn_id, turnId);
      const messageId = stringOf(data.message_id);
      const hydrated = messageId
        ? entries.find(
            (entry) =>
              entry.kind === "assistant" && entry.messageId === messageId,
          )
        : undefined;
      return upsert(entries, {
        id: hydrated?.id ?? `background:${stringOf(data.task_id, turnId)}`,
        kind: "assistant",
        title: "Background agent",
        body: stringOf(data.content, "Background task completed."),
        ...withMedia(mediaOf(data.media)),
        status: "complete",
        turnId: parentTurnId,
        ...(messageId ? { messageId } : {}),
        ...(hasTerminal(entries, parentTurnId) ? { turnSettled: true } : {}),
      });
    }
    case "file_attached": {
      const filePath = stringOf(data.path, "");
      const fileName = filePath.split("/").pop() || filePath || "unknown";
      const sizeBytes = data.size_bytes;
      return upsert(entries, {
        id: `file-attached:${turnId}:${filePath}`,
        kind: "system",
        title: "File attached",
        deliveredPath: filePath,
        body: fileName,
        status: "info",
        turnId,
        ...(filePath &&
        typeof sizeBytes === "number" &&
        Number.isSafeInteger(sizeBytes) &&
        sizeBytes >= 0
          ? { attachmentSizes: { [filePath]: sizeBytes } }
          : {}),
      });
    }
    default:
      return entries.slice();
  }
}

function withMedia(media: readonly string[]): { media?: readonly string[] } {
  return media.length ? { media } : {};
}

function appendMedia(content: string, media: readonly string[]): string {
  if (!media.length) return content;
  const attachments = media.map((path) => `Attachment: ${path}`).join("\n");
  return content ? `${content}\n\n${attachments}` : attachments;
}

/**
 * Reasoning segments are bounded by tool calls: each tool_start increments
 * the segment counter for the turn, so post-tool reasoning starts a new
 * collapsible block instead of appending to an ever-growing single entry.
 */
function reasoningSegment(
  entries: readonly TimelineEntry[],
  turnId: string,
): number {
  let tools = 0;
  for (const entry of entries) {
    if (entry.turnId === turnId && entry.id.startsWith("tool:")) {
      tools += 1;
    }
  }
  return tools;
}

function appendText(
  entries: readonly TimelineEntry[],
  id: string,
  kind: TimelineKind,
  title: string,
  value: unknown,
  turnId: string,
): TimelineEntry[] {
  if (typeof value !== "string") return entries.slice();
  const existing = entries.find(
    (entry) => entry.id === id || entry.streamId === id,
  );
  // rc11 can emit its canonical full persisted segment before queued streaming
  // deltas with larger cursors. Receipt finality wins over delivery order.
  if (
    !value ||
    (kind === "assistant" &&
      (existing?.status === "complete" || existing?.status === "error"))
  ) {
    return entries.slice();
  }
  return upsert(entries, {
    id,
    kind,
    title,
    body: `${existing?.body ?? ""}${value}`,
    status: "running",
    turnId,
    startedAtMs: existing?.startedAtMs ?? Date.now(),
    endedAtMs: Date.now(),
  });
}

/**
 * When a turn completes, its streaming segment entries are superseded by
 * the persisted transcript: drop tails whose text the persisted body
 * already contains (they would render twice — issue #32) and settle any
 * that remain, so no assistant/reasoning entry keeps a stale "running"
 * badge after the terminal event.
 */
function sweepTurnStreamtails(
  entries: readonly TimelineEntry[],
  turnId: string,
  outcome: string,
): TimelineEntry[] {
  const persistedBodies = entries
    .filter(
      (entry) =>
        entry.turnId === turnId &&
        entry.kind === "assistant" &&
        entry.status === "complete",
    )
    .map((entry) => entry.body.trim());
  let changed = false;
  const next: TimelineEntry[] = [];
  for (const entry of entries) {
    if (
      entry.turnId === turnId &&
      entry.status === "running" &&
      (entry.kind === "assistant" ||
        entry.kind === "reasoning" ||
        entry.kind === "tool")
    ) {
      changed = true;
      const body = entry.body.trim();
      if (
        entry.kind === "assistant" &&
        (body === "" || persistedBodies.some((full) => full.includes(body)))
      ) {
        // Duplicate tail: the persisted message already covers it.
        continue;
      }
      next.push({
        ...entry,
        ...(entry.startedAtMs !== undefined
          ? { endedAtMs: entry.endedAtMs ?? Date.now() }
          : {}),
        status:
          entry.kind === "tool"
            ? outcome === "completed" || outcome === "interrupted"
              ? "info"
              : "error"
            : "complete",
        ...(entry.kind === "tool"
          ? { statusLabel: outcome === "completed" ? "Finished" : "Stopped" }
          : {}),
      });
      continue;
    }
    next.push(entry);
  }
  return changed ? next : entries.slice();
}

function settleReasoning(
  entries: readonly TimelineEntry[],
  turnId: string,
): TimelineEntry[] {
  return entries.map((entry) =>
    entry.turnId === turnId &&
    entry.kind === "reasoning" &&
    entry.status === "running"
      ? {
          ...entry,
          status: "complete",
          ...(entry.startedAtMs !== undefined
            ? { endedAtMs: entry.endedAtMs ?? Date.now() }
            : {}),
        }
      : entry,
  );
}

export function settleTimelineTurn(
  entries: readonly TimelineEntry[],
  turnId: string,
  outcome: string,
  body = "",
  usage?: TimelineTurnUsage,
  errorCode?: string,
): TimelineEntry[] {
  const previousTerminal = entries.find(
    (entry) => entry.id === `terminal:${turnId}`,
  );
  const durableStartedAtMs = previousTerminal?.turnStartedAtMs;
  const durableEndedAtMs = previousTerminal?.turnEndedAtMs;
  const startedAtMs = entries
    .filter((entry) => entry.turnId === turnId)
    .flatMap((entry) => [entry.turnStartedAtMs, entry.startedAtMs])
    .filter((value): value is number => value !== undefined)
    .sort((left, right) => left - right)[0];
  const endedAtMs = Date.now();
  return upsert(sweepTurnStreamtails(entries, turnId, outcome), {
    id: `terminal:${turnId}`,
    kind: "system",
    title:
      outcome === "completed"
        ? "Turn complete"
        : outcome === "interrupted"
          ? "Turn stopped"
          : outcome === "rate_limited"
            ? "Turn rate limited"
            : "Turn failed",
    body,
    status:
      outcome === "completed"
        ? "complete"
        : outcome === "rate_limited"
          ? "info"
          : outcome === "interrupted"
            ? "info"
            : "error",
    turnId,
    latestTurnOutcome: outcome,
    ...(errorCode ? { terminalErrorCode: errorCode } : {}),
    ...(durableStartedAtMs !== undefined
      ? { turnStartedAtMs: durableStartedAtMs }
      : {}),
    ...(durableEndedAtMs !== undefined
      ? { turnEndedAtMs: durableEndedAtMs }
      : {}),
    startedAtMs: durableStartedAtMs ?? startedAtMs ?? endedAtMs,
    endedAtMs: durableEndedAtMs ?? endedAtMs,
    ...(usage ? { turnUsage: usage } : {}),
  });
}

function attachTurnCitations(
  entries: readonly TimelineEntry[],
  turnId: string,
  citations: readonly CitationRef[],
): TimelineEntry[] {
  const index = entries.findLastIndex(
    (entry) => entry.turnId === turnId && entry.kind === "assistant",
  );
  if (index < 0) return entries.slice();
  const updated = entries.slice();
  updated[index] = { ...updated[index]!, citations };
  return updated;
}

function attachTurnMedia(
  entries: readonly TimelineEntry[],
  turnId: string,
  media: readonly string[],
): TimelineEntry[] {
  const index = entries.findLastIndex(
    (entry) => entry.turnId === turnId && entry.kind === "assistant",
  );
  if (index < 0) return entries.slice();
  const updated = entries.slice();
  const existing = updated[index]!.media ?? [];
  updated[index] = {
    ...updated[index]!,
    media: [...new Set([...existing, ...media])],
  };
  return updated;
}

function mediaOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function hydratedToolOutcome(
  isError: boolean | undefined,
  previous: TimelineEntry | undefined,
): Pick<TimelineEntry, "status" | "statusLabel"> {
  if (isError !== undefined) return { status: isError ? "error" : "complete" };
  if (previous?.toolSettled) {
    const { status, statusLabel } = previous;
    return statusLabel ? { status, statusLabel } : { status };
  }
  return { status: "info", statusLabel: "Unknown" };
}

function startTool(
  entries: readonly TimelineEntry[],
  entry: TimelineEntry,
): TimelineEntry[] {
  entry = { ...entry, toolArguments: entry.toolArguments ?? entry.body };
  const previous = entries.find((current) => current.id === entry.id);
  if (previous?.toolSettled) {
    // A durable result can precede its start on reconnect.
    if (previous.durableToolOutput)
      return upsert(entries, {
        ...previous,
        title: entry.title,
        toolArguments: entry.toolArguments || previous.toolArguments,
        ...(entry.artifactPath ? { artifactPath: entry.artifactPath } : {}),
      });
    return entries.slice();
  }
  const next =
    previous?.artifactPath && !entry.artifactPath
      ? { ...entry, artifactPath: previous.artifactPath }
      : entry;
  return upsert(
    entries,
    next.turnId && hasTerminal(entries, next.turnId)
      ? {
          ...next,
          status: "info",
          statusLabel: "Background",
          turnSettled: true,
        }
      : next,
  );
}

function progressTool(
  entries: readonly TimelineEntry[],
  turnId: string,
  toolCallId: unknown,
  patch: { body?: string | undefined },
): TimelineEntry[] {
  const id = toolEntryId(turnId, toolCallId);
  const existing = entries.find((entry) => entry.id === id);
  if (existing?.toolSettled) {
    return entries.slice();
  }
  if (!existing) {
    // Reconnecting mid-tool can deliver tool/progress without an earlier
    // tool/started in this client's timeline; materialize the live tool card
    // instead of silently dropping progress updates.
    if (typeof toolCallId !== "string" || !toolCallId.trim()) {
      return entries.slice();
    }
    const background = hasTerminal(entries, turnId);
    return upsert(entries, {
      id,
      kind: "tool",
      title: "Working step",
      body: patch.body ?? "",
      status: background ? "info" : "running",
      ...(background ? { statusLabel: "Background" } : {}),
      turnId,
      startedAtMs: Date.now(),
    });
  }
  return patchEntry(entries, id, {
    ...patch,
    ...(existing.turnId && hasTerminal(entries, existing.turnId)
      ? { status: "info", statusLabel: "Background" }
      : {}),
  });
}

/** Tool call ids are only unique within a turn; retries may reuse them. */
function toolEntryId(turnId: string, toolCallId: unknown): string {
  return `tool:${turnId}:${stringOf(toolCallId, turnId)}`;
}

function completeTool(
  entries: readonly TimelineEntry[],
  turnId: string,
  toolCallId: unknown,
  {
    failure,
    ...result
  }: {
    body?: string;
    status: TimelineStatus;
    statusLabel: string;
    failure: unknown;
  },
): TimelineEntry[] {
  // A result can arrive after its start was lost or evicted. Keep the output
  // using its server-provided call identity; never invent an unscoped tool.
  if (typeof toolCallId !== "string" || !toolCallId.trim())
    return entries.slice();
  const id = toolEntryId(turnId, toolCallId);
  const existing = entries.find((entry) => entry.id === id);
  return upsert(entries, {
    ...(existing ?? {
      id,
      kind: "tool",
      title: "Tool output",
      body: "",
      turnId,
    }),
    ...result,
    ...(existing?.durableToolOutput && existing.body
      ? { body: existing.body }
      : {}),
    readOnlyWriteDenied:
      existing !== undefined &&
      ["write_file", "edit_file", "diff_edit", "apply_patch"].includes(
        existing.title,
      ) &&
      failure ===
        `${existing.title} is not permitted by read-only filesystem access`,
    ...(existing?.startedAtMs !== undefined ? { endedAtMs: Date.now() } : {}),
    toolSettled: true,
    ...(hasTerminal(entries, turnId) ? { turnSettled: true } : {}),
  });
}

function orderHydratedTools(
  entries: TimelineEntry[],
  replayed: NonNullable<SessionHydrateResult["replayed_envelopes"]>,
): TimelineEntry[] {
  const starts = new Map<string, { thread: string; seq: number } | null>();
  for (const envelope of replayed) {
    const { type, data } = envelope.payload;
    if (
      type === "tool_start" &&
      isRecord(data) &&
      typeof data.tool_call_id === "string"
    ) {
      const id = toolEntryId(envelope.turn_id, data.tool_call_id);
      const previous = starts.get(id);
      starts.set(
        id,
        previous === undefined ||
          (previous?.thread === envelope.thread_id &&
            previous.seq === envelope.seq)
          ? { thread: envelope.thread_id, seq: envelope.seq }
          : null,
      );
    }
  }
  const next = entries.slice();
  // Parallel tools can persist in completion order. Restore authoritative
  // start order only inside consecutive, fully identified tool groups.
  // Missing/conflicting starts, raw rows and other content remain boundaries.
  for (let index = 0; index < next.length;) {
    const first = next[index]!;
    const start = first.durableToolOutput ? starts.get(first.id) : null;
    let end = index + 1;
    if (start) {
      while (
        end < next.length &&
        next[end]!.turnId === first.turnId &&
        next[end]!.durableToolOutput &&
        starts.get(next[end]!.id)?.thread === start.thread
      ) {
        end += 1;
      }
      next.splice(
        index,
        end - index,
        ...next
          .slice(index, end)
          .sort(
            (left, right) =>
              starts.get(left.id)!.seq - starts.get(right.id)!.seq,
          ),
      );
    }
    index = end;
  }
  return next;
}

export function canonicalUserId(thread: string, seq: number): string {
  return `user-event:${JSON.stringify([thread, seq])}`;
}

function upsertCanonicalUser(
  entries: readonly TimelineEntry[],
  turnId: string,
  eventId: string,
  text: string,
  files: unknown,
): TimelineEntry[] {
  const replayed = entries.find((entry) => entry.streamId === eventId);
  const users = entries.filter(
    (entry) => entry.kind === "user" && entry.turnId === turnId,
  );
  const optimistic = users.find(
    (entry) =>
      entry.id === `user:${turnId}` && !entry.streamId && entry.body === text,
  );
  const user: TimelineEntry = {
    id:
      replayed?.id ??
      optimistic?.id ??
      (users.length ? eventId : `user:${turnId}`),
    kind: "user",
    title: "You",
    body: text,
    status: "complete",
    turnId,
    streamId: eventId,
    // The turn-start stamp from turn/started must survive the optimistic row
    // being superseded by its canonical echo, or live duration falls back to
    // the first timed step.
    ...((replayed ?? optimistic)?.turnStartedAtMs !== undefined
      ? { turnStartedAtMs: (replayed ?? optimistic)!.turnStartedAtMs }
      : {}),
    ...(optimistic?.attachmentSizes
      ? { attachmentSizes: optimistic.attachmentSizes }
      : {}),
    ...(optimistic?.submittedMedia
      ? { submittedMedia: optimistic.submittedMedia }
      : {}),
    ...canonicalUserFiles(files, optimistic),
  };
  // A drained steer can precede persistence of the original prompt. Match an
  // optimistic prompt by its text; never replace it with an unrelated input.
  // Only the first observed question may need moving before its replies.
  return users.length ? upsert(entries, user) : upsertUser(entries, user);
}

/** Core echoes where each upload landed; the upload handle was only a stand-in. */
function canonicalUserFiles(
  files: unknown,
  optimistic: TimelineEntry | undefined,
): Pick<TimelineEntry, "media" | "attachmentSizes"> {
  const landed = Array.isArray(files)
    ? files.filter(
        (file): file is { path: string; size_bytes?: unknown } =>
          isRecord(file) && typeof file.path === "string",
      )
    : [];
  if (!landed.length)
    return optimistic?.media ? { media: optimistic.media } : {};
  return {
    media: landed.map((file) => file.path),
    attachmentSizes: Object.fromEntries(
      landed.flatMap((file) =>
        typeof file.size_bytes === "number"
          ? [[file.path, file.size_bytes] as const]
          : [],
      ),
    ),
  };
}

function upsertUser(
  entries: readonly TimelineEntry[],
  user: TimelineEntry,
): TimelineEntry[] {
  const existing = entries.findIndex((entry) => entry.id === user.id);
  const previous = existing >= 0 ? entries[existing] : undefined;
  const nextUser = {
    ...user,
    ...(previous?.attachmentSizes && !user.attachmentSizes
      ? { attachmentSizes: previous.attachmentSizes }
      : {}),
    ...(previous?.media && !user.media ? { media: previous.media } : {}),
  };
  const firstReply = entries.findIndex(
    (entry) =>
      entry.turnId === user.turnId &&
      ["reasoning", "tool", "assistant"].includes(entry.kind),
  );
  if (firstReply < 0 || (existing >= 0 && existing < firstReply)) {
    return upsert(entries, nextUser);
  }
  // Canonical user_message can arrive after streaming replies. Place only its
  // display row before that turn's activity; retain every other row's order.
  const next = entries.filter((entry) => entry.id !== user.id);
  next.splice(firstReply, 0, nextUser);
  return next;
}

function patchEntry(
  entries: readonly TimelineEntry[],
  id: string,
  patch: {
    body?: string | undefined;
    status?: TimelineStatus;
    statusLabel?: string;
    endedAtMs?: number;
  },
): TimelineEntry[] {
  return entries.map((entry) =>
    entry.id === id
      ? {
          ...entry,
          ...(patch.body === undefined ? {} : { body: patch.body }),
          ...(patch.status === undefined ? {} : { status: patch.status }),
          ...(patch.statusLabel === undefined
            ? {}
            : { statusLabel: patch.statusLabel }),
          ...(patch.endedAtMs === undefined
            ? {}
            : { endedAtMs: patch.endedAtMs }),
        }
      : entry,
  );
}

function textOf(value: Record<string, unknown>): string {
  return typeof value.text === "string" ? value.text : "";
}

function stringOf(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function terminalErrorText(error: unknown): string {
  if (typeof error === "string") return error;
  if (!isRecord(error)) return "";
  const message = stringOf(error.message).trim();
  if (message) return message;
  const code = stringOf(error.code).trim();
  return code
    ? `Server error (${code}).`
    : "The server could not complete this turn.";
}

function pretty(value: unknown): string {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

/** `openai@host/model (…)` → `model`: the lane's model, not its endpoint. */
function providerModel(provider: string): string {
  const lane = provider.replace(/\s*\(.*$/, "");
  return lane.slice(lane.lastIndexOf("/") + 1);
}

/** The cause in a few words: an HTTP status or timeout, else a short prefix. */
function failoverReason(reason: string): string {
  const cause = /HTTP \d{3}|timed out|timeout|connection \w+/i.exec(reason);
  if (cause) return cause[0];
  return reason.length > 80 ? `${reason.slice(0, 79)}…` : reason;
}

function legacyUsageParts(
  value: Record<string, unknown>,
): TimelineTurnUsage | undefined {
  const nested = projectionUsageParts(value.usage);
  if (nested) return nested;
  const input = typeof value.tokens_in === "number" ? value.tokens_in : null;
  const output = typeof value.tokens_out === "number" ? value.tokens_out : null;
  return input === null && output === null
    ? undefined
    : { input: input ?? 0, output: output ?? 0 };
}

function projectionUsageParts(value: unknown): TimelineTurnUsage | undefined {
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
  const semanticRestoredTokens =
    typeof value.semantic_restored_tokens === "number"
      ? value.semantic_restored_tokens
      : undefined;
  const semanticAnchorCount =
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
    semanticRestoredTokens === undefined
  ) {
    return undefined;
  }
  return {
    input: input ?? 0,
    output: output ?? 0,
    ...(cacheRead !== undefined ? { cacheRead } : {}),
    ...(cacheWrite !== undefined ? { cacheWrite } : {}),
    ...(semanticBoundaryId !== undefined ? { semanticBoundaryId } : {}),
    ...(semanticRestoredTokens !== undefined ? { semanticRestoredTokens } : {}),
    ...(semanticAnchorCount !== undefined ? { semanticAnchorCount } : {}),
    ...(tokPerS !== undefined ? { tokPerS } : {}),
  };
}

function usageText(value: Record<string, unknown>): string {
  const parts = legacyUsageParts(value);
  return parts
    ? `${parts.input} in · ${parts.output} out`
    : "The server settled this turn.";
}
