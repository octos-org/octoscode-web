/** Canonical Core snapshots shared by the protocol decoder and the timeline fold. */
import { snapshot, message, event } from "./hydrate.ts";
export function interrupted() {
  return snapshot(
    [
      event(1, "user_message", { text: "Investigate the failure" }),
      event(2, "assistant_delta", { text: "I found the first cause" }),
      event(3, "turn_terminal", {
        outcome: "interrupted",
        error: {
          code: "connection_closed",
          message: "Connection closed before turn completed",
        },
      }),
    ],
    {
      turns: [{ turn_id: "turn", thread_id: "thread", state: "interrupted" }],
    },
  );
}
export function live() {
  const previous = { thread_id: "previous", turn_id: "previous" };
  const live = { thread_id: "thread", turn_id: "turn" };
  const at = (seq: number) => ({ cursor: { stream: "s", seq } });
  const events = [
    event(1, "user_message", { text: "First question" }, previous),
    event(2, "assistant_delta", { text: "First answer" }, previous),
    event(1, "user_message", { text: "Next question" }, at(3)),
    event(2, "assistant_delta", { text: "Partial reply" }, at(4)),
  ];
  const messages = [
    message(0, "user", "First question", previous),
    message(1, "assistant", "First answer", previous),
    message(2, "user", "Next question"),
  ];
  return snapshot(events, {
    messages,
    turns: [
      { ...previous, state: "completed" },
      { ...live, state: "active" },
    ],
    projection_thread_sequences: { previous: 2, thread: 2 },
  });
}
export function steered(fullOutput = "x".repeat(220)) {
  const prompt = (seq: number, text: string, client_message_id: string) =>
    event(seq, "user_message", { text }, { client_message_id });
  const events = [
    prompt(1, "Question", "question"),
    event(2, "reasoning_delta", { text: "Before tool" }),
    event(3, "tool_start", {
      tool_call_id: "call",
      name: "read_file",
      arguments_preview: "file",
    }),
    event(4, "tool_end", {
      tool_call_id: "call",
      status: "complete",
      output_preview: fullOutput.slice(0, 200) + "...",
    }),
    prompt(5, "Also test it", "steer1"),
    prompt(6, "Also test it", "steer2"),
    event(7, "reasoning_delta", { text: "After tool" }),
    event(8, "assistant_delta", { text: "The answer" }),
    event(9, "assistant_persisted", {
      text: "The answer",
      meta: { message_id: "answer" },
    }),
    event(10, "turn_terminal", { outcome: "completed" }),
  ];
  return snapshot(events, {
    messages: [
      message(0, "user", "Question", { client_message_id: "question" }),
      message(1, "tool", fullOutput, { tool_call_id: "call" }),
      message(2, "user", "Also test it", { client_message_id: "steer1" }),
      message(3, "user", "Also test it", { client_message_id: "steer2" }),
      message(4, "assistant", "The answer", {
        message_id: "answer",
        reasoning_content: "Before toolAfter tool",
      }),
    ],
    turns: [{ turn_id: "turn", thread_id: "thread", state: "completed" }],
  });
}
