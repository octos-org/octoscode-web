import {
  type ProjectionEnvelopeV2,
  type SessionHydrateResult,
} from "@octos-org/octoscode-client";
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
