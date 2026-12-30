import * as replay from "../../../test-fixtures/replay.ts";
import { expect, it } from "vitest";
import {
  completeMessageCount,
  parseReplayLossyEvent,
  parseSessionHydrateResult as parse,
} from "../src/hydrate.ts";
import { message, thread } from "../../../test-fixtures/hydrate.ts";

it("counts v2 persisted messages once even when one reply projects several tools", () => {
  const tool_calls = [{ name: "read_file" }, { name: "search" }];
  const history = parse({
    session: { session_id: "s", message_count: 2 },
    messages: [
      { seq: 1, role: "user", content: "summarize", turn_id: "t" },
      { seq: 2, role: "assistant", content: "done", turn_id: "t", tool_calls },
    ],
  })!;
  const rows = history.messages!;
  expect(rows.map((row) => row.seq)).toEqual([1, 2, 2, 2]);
  expect(completeMessageCount(history)).toBe(2);
  const count = (messages: typeof rows) =>
    completeMessageCount({ ...history, messages });
  expect(completeMessageCount({ ...history, message_count: 3 })).toBeNull();
  expect(count(rows.slice(1))).toBeNull();
  expect(count([...rows, rows.at(-1)!])).toBeNull();
});

it("keeps unavailable v2 attachments out of downloadable media", () => {
  const media = [
    { handle: "up/abc/report.pdf", filename: "report.pdf" },
    { handle: "v2-ref:/old/photos/a.png", filename: "a.png" },
  ];
  const messages = [{ seq: 1, role: "assistant", content: "", media }];
  const result = parse({ session: { session_id: "legacy" }, messages });
  expect(result?.messages?.[0]).toMatchObject({
    media: ["up/abc/report.pdf"],
    unavailable_media: ["a.png"],
  });
});

it("scopes replay envelopes to the session and parses authoritative messages", () => {
  const session_id = "coding:local:main";
  const thread_id = "thread-1";
  const data = { tool_call_id: "tool-1", status: "complete" };
  const replay = {
    thread_id,
    seq: 2,
    cursor: { stream: session_id, seq: 11 },
    turn_id: "turn-1",
    payload: { type: "tool_end", data },
  };
  const result = parse({
    ...thread(session_id, 12),
    messages: [message(1, "assistant", "done")],
    replayed_tool_envelopes: [replay],
  });
  expect(result).toMatchObject({
    session_id,
    messages: [{ content: "done" }],
    replayed_tool_envelopes: [{ session_id, thread_id }],
  });
});

it("reads around Core's omission marker in a shortened history", () => {
  const marker = {
    __octos_preview_omitted__: { count: 4, head_kept: 1, tail_kept: 1 },
  };
  const result = parse({
    ...thread("s", 9),
    messages: [message(1, "user", "m1"), marker, message(6, "user", "m6")],
    replayed_projection_envelopes: [marker],
    projection_thread_sequences: { t: 3 },
  });
  expect(result?.messages?.map((m) => m.seq)).toEqual([1, 6]);
  expect(result?.omitted_messages).toEqual({ count: 4, after_seq: 1 });
  expect(completeMessageCount(result!)).toBeNull();
  expect(result?.replayed_projection_envelopes).toBeUndefined();
});

it("rejects malformed message rows even with a matching cursor", () => {
  const messages = [{ seq: "one" }];
  expect(parse({ ...thread("s"), messages })).toBeNull();
  expect(
    parse({ ...thread("session"), session_id: "coding:local:main", messages }),
  ).toBeNull();
});
it("parses the explicit replay-loss signal", () => {
  const signal = {
    session_id: "coding:local:main",
    dropped_count: 4,
    last_durable_cursor: { stream: "session", seq: 22 },
  };
  expect(parseReplayLossyEvent(structuredClone(signal))).toEqual(signal);
});

it.each([replay.interrupted, replay.live, replay.steered])(
  "accepts canonical %s history without losing event identity",
  (sample) => {
    const data = sample();
    const wire = parse(data);
    expect(wire?.replayed_projection_envelopes).toEqual(
      data.replayed_projection_envelopes,
    );
    expect(wire?.projection_thread_sequences).toEqual(
      data.projection_thread_sequences,
    );
  },
);
it("rejects malformed, foreign, duplicate, or future replay before accepting its cursor", () => {
  const event = {
    thread_id: "t",
    turn_id: "turn",
    seq: 5,
    payload: { type: "turn_terminal", data: { outcome: "interrupted" } },
  };
  const valid = {
    ...thread("s", 10),
    replayed_projection_envelopes: [event],
    projection_thread_sequences: { t: 5, compacted: 12 },
  };
  expect(parse(valid)).not.toBeNull();
  for (const projection_thread_sequences of [
    null,
    { t: -1 },
    { t: Number.MAX_SAFE_INTEGER + 1 },
    { t: 4 },
    { "": 5 },
    {},
    undefined,
  ]) {
    expect(parse({ ...valid, projection_thread_sequences })).toBeNull();
  }
  const invalid = [
    { session_id: "foreign" },
    { cursor: { stream: "s", seq: 11 } },
    { cursor: { stream: "foreign", seq: 1 } },
    { payload: { type: "turn_terminal", data: { outcome: "invented" } } },
  ];
  for (const replayed_projection_envelopes of [
    undefined,
    [event, event],
    ...invalid.map((change) => [{ ...event, ...change }]),
  ]) {
    expect(parse({ ...valid, replayed_projection_envelopes })).toBeNull();
  }
});
