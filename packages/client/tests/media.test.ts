import { handle, media } from "./fixtures/http.ts";
import { afterEach, expect, it, vi } from "vitest";
import { blobApiUrl, uploadedHandleForProfile } from "../src/media.ts";

afterEach(() => vi.unstubAllGlobals());
it("obtains transfer credentials from the client without placing them in URLs", async () => {
  const { commands, requests } = await media(Response.json([handle("p1")]));
  await commands.upload(new File(["candidate"], "note.txt"));
  const { url, headers } = requests[0]!;
  expect(new URL(url).search).toBe("");
  expect(headers.get("Authorization")).toBe("Bearer synthetic-blob-token");
});

it("keeps routing prefixes and rejects ambiguous endpoints and credentials", () => {
  const route = "wss://example.invalid/prefix/api/ui-protocol/ws?token=x";
  const upload = (url: string) => blobApiUrl(url, "upload");
  expect(upload(route).href).toBe("https://example.invalid/prefix/api/upload");
  expect(() => upload("wss://example.invalid/custom")).toThrow("custom");
  const unsafe = "https://user:password@example.invalid";
  expect(() => blobApiUrl(unsafe, "files")).toThrow("credentials");
});

it("restricts upload handles to the selected profile", () => {
  expect(uploadedHandleForProfile(handle("p1"), "p1")).toBe(true);
  for (const path of [handle("p2"), handle("p1/.."), "/private/key"])
    expect(uploadedHandleForProfile(path, "p1")).toBe(false);
});

it.each([
  [404, "gone.md", "no longer in the workspace"],
  [500, "err.md", "Authenticated file transfer failed"],
] as const)(
  "distinguishes download failure %i",
  async (status, file, reason) => {
    const { commands } = await media(new Response("unavailable", { status }));
    await expect(commands.download(file)).rejects.toThrow(reason);
  },
);
