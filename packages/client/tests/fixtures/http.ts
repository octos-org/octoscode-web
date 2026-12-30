import { vi } from "vitest";
import { OctosUiClient } from "../../src/client.ts";
import { makeCaps } from "./caps.ts";
/** Capture the request seen by fetch, preserving URL, method and normalized headers. */
export function httpResponses(...responses: Response[]) {
  const requests: Request[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    requests.push(new Request(input, init));
    const response = responses.shift();
    if (!response) throw new Error("Unexpected HTTP request");
    return response;
  };
  return { fetch, requests };
}

const capabilities = makeCaps({
  methods: ["turn/start", "session/files.list"],
});
export const handle = (owner: string) =>
  "up/" + btoa(owner + "/unique_note.txt").replace(/=+$/, "") + "/note.txt";
const options = {
  endpoint: "wss://example.invalid/api/ui-protocol/ws?token=must-not-keep",
  token: "synthetic-blob-token",
  profileId: "p1",
  sessionId: "p1:local:tui#A",
  capabilities,
};

export async function media(...responses: Response[]) {
  const { fetch, requests } = httpResponses(...responses);
  vi.stubGlobal("fetch", fetch);
  const client = new OctosUiClient(options);
  const commands = await client.mediaCommands(
    options.sessionId,
    options.profileId,
    capabilities,
  );
  return { commands, requests };
}
