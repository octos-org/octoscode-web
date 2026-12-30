import { expect, type APIRequestContext, type Page } from "@playwright/test";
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

/** Send an ownership event and wait until that session has rendered its marker. */
export function scopeEvents(
  request: APIRequestContext,
  page: Page,
  session_id: string,
) {
  return async (event: string) => {
    const query = new URLSearchParams({ session_id, event });
    await fixtureCommand(request, `scope/inject?${query}`);
    const text = "Scope ownership barrier: " + event;
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  };
}
