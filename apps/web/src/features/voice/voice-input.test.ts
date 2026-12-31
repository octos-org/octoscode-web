import { expect, it } from "vitest";
import { VoiceInput } from "./voice-input.ts";

function recording() {
  const frames: number[] = [];
  const events: string[] = [];
  const input = new VoiceInput({
    begin: () => events.push("begin"),
    send: (frame) => frames.push(frame[0]!),
    commit: () => events.push("commit"),
  });
  let seq = 0;
  return {
    input,
    frames,
    events,
    capture(rms: number, speaker = false) {
      input.capture(Int16Array.of(++seq), rms, speaker);
    },
  };
}

it("keeps the start of a quiet phrase across short gaps during speaker playback", () => {
  const { frames, events, capture } = recording();
  for (let i = 0; i < 54; i++) capture(0.01, true);
  for (let i = 0; i < 18; i++) capture(i % 3 === 0 ? 0.01 : 0.041, true);
  expect(events).toEqual(["begin"]);
  expect(frames).toEqual(Array.from({ length: 72 }, (_, i) => i + 1));
  for (let i = 0; i < 69; i++) capture(0);
  expect(events).toEqual(["begin"]);
  capture(0);
  expect(events).toEqual(["begin", "commit"]);
});

it("ignores sparse clicks and residual speaker audio", () => {
  const { frames, events, capture } = recording();
  for (let i = 0; i < 200; i++) capture(i % 6 ? 0.025 : 0.12, true);
  expect(events).toEqual([]);
  expect(frames).toEqual([]);
});

it("never replays captured audio after mute or reset", () => {
  const { capture, frames, input } = recording();
  for (let i = 0; i < 20; i++) capture(0.01);
  input.reset();
  for (let i = 0; i < 15; i++) capture(0.04);
  expect(frames[0]).toBe(21);
  expect(frames.at(-1)).toBe(35);
});
