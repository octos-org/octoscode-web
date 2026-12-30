import { expect, it, vi } from "vitest";
import {
  inventory,
  signIn,
} from "../../../../../packages/client/tests/fixtures/inventory.ts";
import {
  completed,
  id,
  started,
} from "../../../../../test-fixtures/connectors.ts";
import * as oauth from "./connector-oauth.ts";

it("accepts only this sign-in's state, origin and callback path", async ({
  onTestFinished,
}) => {
  // Use the two ports of a real message channel for the opener and callback page.
  const { port1, port2 } = new MessageChannel();
  port1.start();
  oauth.setOAuthChannelForTests(() => port1);
  onTestFinished(() => {
    oauth.setOAuthChannelForTests(() => null);
    port2.close();
  });
  const origin = "https://octos.example";
  const path = oauth.OAUTH_CALLBACK_PATH;
  const connection = {};
  const profileId = "coding";
  const { commands, request } = inventory(signIn, profileId);
  const redirect_uri = origin + path;
  request
    .mockResolvedValueOnce({ ...started, redirect_uri, expires_at: undefined })
    .mockResolvedValueOnce(completed);
  const finish = vi.spyOn(commands, "completeOAuth");
  await oauth.startConnectorOAuth({
    connection,
    profileId,
    connectorId: id,
    commands: async () => commands,
    origin,
    callbackServed: true,
    window: { closed: false, close: vi.fn(), location: { replace: vi.fn() } },
  });
  const callback = async (url: string) => {
    const delivered = new Promise<void>((resolve) =>
      port1.addEventListener("message", () => resolve(), { once: true }),
    );
    port2.postMessage({ type: "callback", url });
    await delivered;
  };
  const query = "?code=c&state=s";
  await callback(origin + path + "?code=c&state=someone-else");
  await callback("https://evil.example" + path + query);
  await callback(origin + "/elsewhere" + query);
  expect(finish).not.toHaveBeenCalled();
  expect(oauth.connectorOAuthState(connection, profileId, id)?.kind).toBe(
    "waiting",
  );
  const valid = origin + path + query;
  await callback(valid);
  expect(finish).toHaveBeenCalledExactlyOnceWith(started.flow_id, valid);
});
