import { expect, type APIRequestContext } from "@playwright/test";
import { FIXTURE_ORIGIN } from "./fixture-session";

/** Send a command to this shard's private fixture. */
export function postFixture(
  request: APIRequestContext,
  path: string,
  options?: Parameters<APIRequestContext["post"]>[1],
) {
  return request.post(`${FIXTURE_ORIGIN}/__test__/${path}`, options);
}

/** Make session/list attest to the requested workspace, as Core does. */
export function scopeSessionList(
  request: APIRequestContext,
  workspace: string,
) {
  return fixtureCommand(
    request,
    `session-list/scoped?workspace=${encodeURIComponent(workspace)}`,
  );
}

export async function fixtureCommand(
  request: APIRequestContext,
  path: string,
  options?: Parameters<APIRequestContext["post"]>[1],
) {
  const response = await postFixture(request, path, options);
  expect(response.status(), path).toBe(204);
}

export async function fixtureState(request: APIRequestContext, path: string) {
  const response = await request.get(`${FIXTURE_ORIGIN}/__test__/${path}`);
  expect(response.status(), path).toBe(200);
  return response.json();
}

/** The fixture holds the terminal of each of the next `count` turns to start. */
export async function holdTerminals(
  request: APIRequestContext,
  count = 1,
): Promise<void> {
  for (let index = 0; index < count; index += 1)
    await fixtureCommand(request, "terminal/hold-next");
}

/** Waits until the fixture is holding a terminal for `sessionId`. */
export async function terminalHeld(
  request: APIRequestContext,
  sessionId: string,
): Promise<void> {
  await expect
    .poll(
      async () => {
        const state = (await fixtureState(request, "terminal/state")) as {
          held: { session_id: string }[];
        };
        return state.held.map((held) => held.session_id);
      },
      { timeout: 20_000 },
    )
    .toContain(sessionId);
}

/** Releases `sessionId`'s held terminal once the fixture is holding one. */
export async function releaseTerminal(
  request: APIRequestContext,
  sessionId: string,
): Promise<void> {
  await terminalHeld(request, sessionId);
  await fixtureCommand(
    request,
    `terminal/release?session_id=${encodeURIComponent(sessionId)}`,
  );
}

/** Drops every socket the fixture holds, as a network blip would. */
export async function disconnect(request: APIRequestContext): Promise<void> {
  await fixtureCommand(request, "disconnect");
}
