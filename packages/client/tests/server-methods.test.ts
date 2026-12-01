import { describe, expect, it } from "vitest";
import { connectClient, sentFrame, reply } from "./fixtures/socket-client.ts";

/** `server/shutdown`: stop a local `octos serve --solo` from a client. */

describe("server/shutdown", () => {
  it("sends server/shutdown and resolves once the server acknowledges", async () => {
    const { client, socket } = await connectClient();
    const stopping = client.stopServer();
    const frame = sentFrame(socket, -1);
    expect(frame).toMatchObject({ method: "server/shutdown", params: {} });
    reply(socket, frame.id, { stopping: true });
    await expect(stopping).resolves.toEqual({ stopping: true });
  });
});
