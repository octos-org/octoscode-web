import { CORE_UI_METHODS } from "@octos-org/octoscode-client/protocol";
import type {
  ProjectionEnvelopeV2,
  RpcNotification,
} from "@octos-org/octoscode-client";
import type { SseEvent } from "./lib/fixture-types.ts";

// Core's historical fixtures describe actions, including the browser going
// offline. Encode the projections delivered by the current Core transport.
export type ReplayFrame = RpcNotification | "disconnect" | "resume";

export function projectionFrames(events: SseEvent[]): ReplayFrame[] {
  const frames: ReplayFrame[] = [];
  const sequences = new Map<string, number>();
  let cursor = 0;
  for (const event of events.toSorted((a, b) => a.t - b.t)) {
    if (event.type === "connection_drop") {
      frames.push("disconnect");
      continue;
    }
    if (event.type === "connection_resume") {
      // The seed resumes from before the first event. The retransmitted
      // envelopes carry their original per-thread and ledger sequences.
      frames.push("resume");
      sequences.clear();
      cursor = 0;
      continue;
    }
    const parent =
      event.type === "recovery_turn"
        ? event.originating_turn_id
        : event.turn_id;
    let thread = parent;
    let type: string;
    let data: unknown;
    switch (event.type) {
      case "user_sent":
        type = "user_message";
        data = { text: event.text };
        break;
      case "turn_started":
        // The ack is a legacy notification. The input is already projected.
        continue;
      case "message_delta":
        type = "assistant_delta";
        data = { text: event.text, assistant_segment_id: parent + ":answer" };
        break;
      case "turn_error":
      case "turn_completed":
        type = "turn_terminal";
        data =
          event.type === "turn_error"
            ? {
                outcome: "errored",
                error: { code: event.code, message: event.message },
              }
            : { outcome: "completed" };
        break;
      case "tool_started":
        type = "tool_start";
        data = { tool_call_id: event.tool_call_id, name: event.tool_name };
        break;
      case "tool_progress":
        type = "tool_progress";
        data = {
          tool_call_id: event.tool_call_id,
          message: event.message ?? "",
        };
        break;
      case "tool_completed":
        type = "tool_end";
        data = {
          tool_call_id: event.tool_call_id,
          status: event.success ? "complete" : "error",
          output_preview: event.output_preview,
        };
        break;
      case "background_result":
      case "recovery_turn": {
        const task =
          event.type === "recovery_turn"
            ? event.recovery_turn_id
            : String(event.t);
        thread = parent + ":background:" + task;
        type = "background/spawn_complete";
        data = {
          parent_turn_id: parent,
          task_id: task,
          content: event.text,
          message_id: thread,
          source: "background",
          persisted_at: new Date(event.t).toISOString(),
          ...(event.type === "background_result" && event.attachments?.length
            ? { media: event.attachments.map((item) => item.path) }
            : {}),
        };
        break;
      }
    }
    const seq = (sequences.get(thread) ?? 0) + 1;
    sequences.set(thread, seq);
    const params: ProjectionEnvelopeV2 = {
      session_id: event.session_id,
      thread_id: thread,
      turn_id: thread,
      seq,
      ...(event.type === "user_sent" ? { client_message_id: event.cmid } : {}),
      cursor: { stream: event.session_id, seq: ++cursor },
      payload: { type, data },
    };
    frames.push({
      jsonrpc: "2.0",
      method: CORE_UI_METHODS.PROJECTION_ENVELOPE,
      params,
    });
  }
  return frames;
}
