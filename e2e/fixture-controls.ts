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
