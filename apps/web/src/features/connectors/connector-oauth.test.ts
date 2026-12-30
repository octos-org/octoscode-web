import { expect, it, vi } from "vitest";
import {
  parseMcpConnectorMutation,
  parseMcpOAuthStart,
} from "@octos-org/octoscode-client/inventory";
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
  const commands = {
    startOAuth: vi.fn().mockResolvedValue(
      parseMcpOAuthStart({
        ...started,
        redirect_uri: origin + path,
        expires_at: undefined,
      }),
    ),
    completeOAuth: vi
      .fn()
      .mockResolvedValue(parseMcpConnectorMutation(completed)),
    cancelOAuth: vi.fn(),
    revokeOAuth: vi.fn(),
  };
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
  expect(commands.completeOAuth).not.toHaveBeenCalled();
  expect(oauth.connectorOAuthState(connection, profileId, id)?.kind).toBe(
    "waiting",
  );
  const valid = origin + path + query;
  await callback(valid);
  expect(commands.completeOAuth).toHaveBeenCalledExactlyOnceWith(
    started.flow_id,
    valid,
  );
});
