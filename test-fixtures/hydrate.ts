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
