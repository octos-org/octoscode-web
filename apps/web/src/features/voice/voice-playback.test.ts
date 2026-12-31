import { expect, it, vi } from "vitest";
import { VoicePlayback } from "./voice-playback.ts";

function playback() {
  const events: string[] = [];
  const output = {
    decode: vi.fn(async (_bytes: ArrayBuffer) => new Float32Array(480)),
    render: (_pcm: Float32Array, ticket: number) =>
      events.push("render " + ticket),
    clear: () => events.push("clear"),
    speaking: () => events.push("speaking"),
    drained: () => events.push("drained"),
    failed: (error: unknown) => events.push(String(error)),
  };
  return { player: new VoicePlayback(output), events, decode: output.decode };
}

it("waits for the final audible chunk even if generation ends in the same task", async () => {
  const { player, events } = playback();
  player.enqueue(new ArrayBuffer(8));
  player.finish();
  expect(events).toEqual([]);
  await Promise.resolve();
  expect(events).toEqual(["render 1"]);
  player.playing(1);
  expect(events.at(-1)).toBe("speaking");
  player.played(1);
  expect(events.at(-1)).toBe("drained");
  expect(player.reset()).toBe(1);
});

it("ignores the old decode and old worklet messages after an interrupt", async () => {
  const { player, events } = playback();
  player.enqueue(new ArrayBuffer(8));
  player.finish();
  expect(player.reset()).toBe(0);
  player.enqueue(new ArrayBuffer(8));
  player.finish();
  await Promise.resolve();
  player.playing(1);
  player.played(1);
  expect(events).toEqual(["clear", "render 2"]);
  player.playing(2);
  player.played(2);
  expect(events).toEqual(["clear", "render 2", "speaking", "drained"]);
});

it("keeps at most two decoded chunks in flight and counts only completed chunks", async () => {
  const { player, events, decode } = playback();
  for (let i = 0; i < 4; i++) player.enqueue(new ArrayBuffer(8));
  player.finish();
  await Promise.resolve();
  await Promise.resolve();
  expect(decode).toHaveBeenCalledTimes(2);
  player.played(1);
  await Promise.resolve();
  expect(events).toEqual(["render 1", "render 2", "render 3"]);
  player.playing(2);
  expect(player.reset()).toBe(1);
});

it("recovers when audio finishes before the turn or when there is no audio", async () => {
  const { player, events } = playback();
  player.enqueue(new ArrayBuffer(8));
  await Promise.resolve();
  player.played(1);
  expect(events).toEqual(["render 1"]);
  player.finish();
  expect(events.at(-1)).toBe("drained");
  player.reset();
  player.finish();
  expect(events.slice(-2)).toEqual(["clear", "drained"]);
});

it("reports a decode failure without reporting successful drain", async () => {
  const { player, events, decode } = playback();
  decode.mockRejectedValueOnce(new Error("bad wav"));
  player.enqueue(new ArrayBuffer(8));
  player.finish();
  await Promise.resolve();
  await Promise.resolve();
  expect(events).toEqual(["Error: bad wav"]);
});
