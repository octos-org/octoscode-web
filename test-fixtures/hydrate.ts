import {
  type ProjectionEnvelopeV2,
  type SessionHydrateResult,
} from "../packages/client/src/types.ts";
export function event(
  seq: number,
  type: string,
  data: unknown,
  extra: Partial<ProjectionEnvelopeV2> = {},
): ProjectionEnvelopeV2 {
  return {
    session_id: "s",
    thread_id: "thread",
    turn_id: "turn",
    seq,
    cursor: { stream: "s", seq },
    payload: { type, data },
    ...extra,
  };
}
export function snapshot(
  events: ProjectionEnvelopeV2[],
  extra: Partial<SessionHydrateResult> = {},
): SessionHydrateResult {
  return {
    session_id: "s",
    cursor: { stream: "s", seq: 100 },
    messages: [],
    replayed_projection_envelopes: events,
    projection_thread_sequences: { thread: events.length },
    ...extra,
  };
}
export function message(
  seq: number,
  role: string,
  content: string,
  extra: Partial<NonNullable<SessionHydrateResult["messages"]>[number]> = {},
) {
  return {
    seq,
    role,
    content,
    media: [],
    persisted_at: "2026-09-15T00:00:00Z",
    thread_id: "thread",
    ...extra,
  };
}

/** Canonical empty Core thread shared by history and hydrate responses. */
export function thread(session_id: string, seq = 1) {
  return {
    session_id,
    cursor: { stream: session_id, seq },
    messages: [],
    threads: [],
    turns: [],
    pending_approvals: [],
    pending_questions: [],
  };
}

/** KV usage as sent both on live turn completion and by the slim hydrate route. */
export const usage = {
  input_tokens: 5280,
  output_tokens: 640,
  cache_read_tokens: 261120,
  semantic_boundary_id: "auto_post_think@261120",
  semantic_restored_tokens: 261120,
  semantic_anchor_count: 23,
  tok_per_s: 99.7,
};

/** A user/assistant pair in a Core history page. The last answer may be missing after an interrupt. */
export function historyTurn(
  turn_id: string,
  prompt: string,
  reply?: string,
  firstSeq = 1,
) {
  const messages = [message(firstSeq, "user", prompt, { turn_id })];
  if (reply !== undefined)
    messages.push(message(firstSeq + 1, "assistant", reply, { turn_id }));
  const state = reply === undefined ? "interrupted" : "completed";
  return { messages, turn: { turn_id, state } };
}

/** Native anchor metadata and its corresponding slim assistant message. */
export const boundary_id = usage.semantic_boundary_id;
const anchor = {
  boundary_id,
  token_pos: 261120,
  tier: "l1",
  kind: "reasoning_cut",
  auto_detected: true,
};

export const session_id = "web-1";
export const listed = { available: true, semantic_v1: true, anchors: [anchor] };
export const fork = {
  ok: true,
  boundary_id,
  engine_ctx_id: "ctx_fork_1",
  session: {
    session_id: "web-fork-1",
    profile_id: "local",
    workspace_root: "/tmp/ws",
    title: "Research · " + boundary_id,
  },
};

export function slimMessage(usageDetails = usage) {
  return {
    session: { session_id },
    messages: [
      {
        id: "m1",
        seq: 1,
        role: "assistant",
        content: "Done.",
        created_at: "2026-12-26T12:00:00Z",
        turn_id: "t1",
        usage: usageDetails,
      },
    ],
    turn_state: { running: false },
  };
}

/** The native code review acknowledgement used by both protocols and the queue. */
export function reviewAccepted(session_id: unknown, turn_id: unknown) {
  return {
    accepted: true,
    session_id,
    turn_id,
    workflow: "code_review",
    backend: "native",
    agent_count: 3,
  };
}

export const turnEndUsage = {
  input_tokens: 1000,
  output_tokens: 200,
  cache_read_tokens: 99000,
  semantic_boundary_id: "octos_turn_end",
  semantic_restored_tokens: 99000,
  semantic_anchor_count: 12,
  tok_per_s: 88.2,
};
