import { describe, expect, it } from "vitest";
import {
  completeMessageCount,
  parseReplayLossyEvent,
  parseSessionHydrateResult,
} from "../src/hydrate.ts";

describe("session hydrate contract", () => {
  it("counts v2 persisted messages once even when one reply projects several tools", () => {
    const history = parseSessionHydrateResult({
      session: { session_id: "s", message_count: 2 },
      messages: [
        { seq: 1, role: "user", content: "summarize", turn_id: "t" },
        {
          seq: 2,
          role: "assistant",
          content: "done",
          turn_id: "t",
          tool_calls: [{ name: "read_file" }, { name: "search" }],
        },
      ],
    })!;
    expect(history.messages?.map((row) => row.seq)).toEqual([1, 2, 2, 2]);
    expect(completeMessageCount(history)).toBe(2);
    expect(completeMessageCount({ ...history, message_count: 3 })).toBeNull();
    expect(
      completeMessageCount({
        ...history,
        messages: history.messages!.slice(1),
      }),
    ).toBeNull();
    expect(
      completeMessageCount({
        ...history,
        messages: [...history.messages!, history.messages!.at(-1)!],
      }),
    ).toBeNull();
  });

  it("keeps names of unavailable v2 attachments out of downloadable media", () => {
    const result = parseSessionHydrateResult({
      session: { session_id: "legacy" },
      messages: [
        {
          seq: 1,
          role: "assistant",
          content: "",
          media: [
            { handle: "up/abc/report.pdf", filename: "report.pdf" },
            { handle: "v2-ref:/old/photos/a.png", filename: "a.png" },
          ],
        },
      ],
    });
    expect(result?.messages?.[0]).toMatchObject({
      media: ["up/abc/report.pdf"],
      unavailable_media: ["a.png"],
    });
  });

  it("parses authoritative messages and injects session scope into replay envelopes", () => {
    const result = parseSessionHydrateResult({
      session_id: "coding:local:main",
      cursor: { stream: "coding:local:main", seq: 12 },
      messages: [
        {
          seq: 1,
          role: "assistant",
          content: "done",
          persisted_at: "2026-08-26T00:00:00Z",
          media: [],
        },
      ],
      replayed_tool_envelopes: [
        {
          thread_id: "thread-1",
          seq: 2,
          cursor: { stream: "coding:local:main", seq: 11 },
          turn_id: "turn-1",
          payload: {
            type: "tool_end",
            data: { tool_call_id: "tool-1", status: "complete" },
          },
        },
      ],
    });

    expect(result).toMatchObject({
      session_id: "coding:local:main",
      messages: [{ content: "done" }],
      replayed_tool_envelopes: [
        { session_id: "coding:local:main", thread_id: "thread-1" },
      ],
    });
  });

  it("reads around Core's omission marker in a shortened history", () => {
    const message = (seq: number) => ({
      seq,
      role: "user",
      content: `m${seq}`,
      persisted_at: "2026-12-01T00:00:00Z",
    });
    const marker = {
      __octos_preview_omitted__: { count: 4, head_kept: 1, tail_kept: 1 },
    };
    const result = parseSessionHydrateResult({
      session_id: "s",
      cursor: { stream: "s", seq: 9 },
      messages: [message(1), marker, message(6)],
      replayed_projection_envelopes: [marker],
      projection_thread_sequences: { t: 3 },
    });
    expect(result?.messages?.map((m) => m.seq)).toEqual([1, 6]);
    expect(result?.omitted_messages).toEqual({ count: 4, after_seq: 1 });
    expect(completeMessageCount(result!)).toBeNull();
    expect(result?.replayed_projection_envelopes).toBeUndefined();
  });

  it("fails closed on malformed message rows", () => {
    expect(
      parseSessionHydrateResult({
        session_id: "coding:local:main",
        cursor: { stream: "session", seq: 1 },
        messages: [{ seq: "one" }],
      }),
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

  it("rejects malformed, foreign, duplicate, or future replay before accepting its cursor", () => {
    for (const change of [
      { projection_thread_sequences: null },
      { projection_thread_sequences: { t: -1 } },
      { projection_thread_sequences: { t: Number.MAX_SAFE_INTEGER + 1 } },
      { projection_thread_sequences: { t: 4 } },
      { projection_thread_sequences: { "": 5 } },
      { projection_thread_sequences: {} },
      { replayed_projection_envelopes: undefined },
      { projection_thread_sequences: undefined },
      { replayed_projection_envelopes: [canonicalEvent(), canonicalEvent()] },
      ...[
        { session_id: "foreign" },
        { cursor: { stream: "s", seq: 11 } },
        { cursor: { stream: "foreign", seq: 1 } },
        { payload: { type: "turn_terminal", data: { outcome: "invented" } } },
      ].map((change) => ({
        replayed_projection_envelopes: [{ ...canonicalEvent(), ...change }],
      })),
    ]) {
      expect(
        parseSessionHydrateResult({ ...canonicalHydrate(), ...change }),
      ).toBeNull();
    }
  });
});

const canonicalEvent = () => ({
  thread_id: "t",
  turn_id: "turn",
  seq: 5,
  payload: { type: "turn_terminal", data: { outcome: "interrupted" } },
});
const canonicalHydrate = (): Record<string, unknown> => ({
  session_id: "s",
  cursor: { stream: "s", seq: 10 },
  replayed_projection_envelopes: [canonicalEvent()],
  projection_thread_sequences: { t: 5, compacted: 12 },
});
