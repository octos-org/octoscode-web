import { expect, it } from "vitest";
import { connectClient, sentFrame, reply } from "./fixtures/socket-client.ts";

const empty = {
  observed_at: "2026-12-01T12:00:00Z",
  config_display_path: null,
  bots: [],
};

it.each([
  ["server/shutdown", "stopServer", { stopping: true }],
  ["im/status/get", "readImStatus", empty],
] as const)(
  "%s sends no scope and decodes the server reply",
  async (method, call, result) => {
    const { client, socket } = await connectClient();
    const pending = client[call]();
    const frame = sentFrame(socket, -1);
    expect(frame).toMatchObject({ method, params: {} });
    reply(socket, frame.id, result);
    await expect(pending).resolves.toEqual(result);
  },
);
