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

it("drives RFC 8628 device code polling until authorized", async () => {
  vi.useFakeTimers();
  try {
    const connection = {};
    const profileId = "coding";
    const pollDeviceOAuth = vi
      .fn()
      .mockResolvedValueOnce({ completed: false, pending: true, pollIntervalSecs: 2 })
      .mockResolvedValueOnce({
        completed: true,
        pending: false,
        mutation: {
          created: false,
          deleted: false,
          listed: true,
          completed: true,
          runtime: { restartRequired: false, effectiveFrom: "now" },
        },
      });
    const commands: oauth.OAuthCommands = {
      startOAuth: vi.fn().mockResolvedValue({
        flowId: "dev-flow-1",
        authorizationUrl: "https://github.com/login/device",
        redirectUri: "",
        completion: "device_code",
        userCode: "ABCD-1234",
        verificationUri: "https://github.com/login/device",
        pollIntervalSecs: 2,
      }),
      completeOAuth: vi.fn(),
      pollDeviceOAuth,
      cancelOAuth: vi.fn().mockResolvedValue(undefined),
      revokeOAuth: vi.fn(),
    };
    const win = { closed: false, close: vi.fn(), location: { replace: vi.fn() } };
    await oauth.startConnectorOAuth({
      connection,
      profileId,
      connectorId: id,
      commands: async () => commands,
      origin: "https://octos.example",
      callbackServed: true,
      window: win,
    });
    expect(win.location.replace).toHaveBeenCalledWith(
      "https://github.com/login/device",
    );
    expect(oauth.connectorOAuthState(connection, profileId, id)).toMatchObject({
      kind: "device_waiting",
      userCode: "ABCD-1234",
    });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(pollDeviceOAuth).toHaveBeenCalledTimes(1);
    expect(oauth.connectorOAuthState(connection, profileId, id)?.kind).toBe(
      "device_waiting",
    );
    await vi.advanceTimersByTimeAsync(2_000);
    expect(pollDeviceOAuth).toHaveBeenCalledTimes(2);
    expect(oauth.connectorOAuthState(connection, profileId, id)).toEqual({
      kind: "authorized",
      takesEffect: "now",
    });
  } finally {
    vi.useRealTimers();
  }
});
