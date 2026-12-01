import { interceptRequests } from "./wire";
import { expect, test, type Page } from "@playwright/test";
import {
  messageBox,
  authenticate,
  connect,
  startSession,
  FIXTURE_ORIGIN,
} from "./fixture-session";
import { composer } from "./sessions";
import { observeFrames } from "./turn-observers";

const SAVED_REFERENCE = [
  "/workspace/saved-link",
  "_main",
  "_main:api:web-saved-link",
] as const;

async function createConversation(page: Page) {
  await startSession(page, SAVED_REFERENCE[0]);
  // Run a turn so the bookmark restores a real persisted transcript.
  await composer(page).fill("Show the Markdown transcript surface");
  await composer(page).press("Enter");
  await expect(page.locator(".markdown-body").first()).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("s"))
    .not.toBeNull();
}

test("opens a bookmarked conversation in a fresh browser only after an explicit choice", async ({
  page,
  browser,
}) => {
  await createConversation(page);
  await expect(
    page.getByRole("button", { name: "Copy code block" }),
  ).toBeVisible();
  const savedUrl = page.url();
  const key = new URL(savedUrl).searchParams.get("s")!;
  const reference = JSON.parse(key) as string[];
  const originalTranscript = await page
    .locator(".markdown-body")
    .allTextContents();
  const freshPage = await browser.newPage();
  try {
    const wire = observeFrames(freshPage);
    await freshPage.goto(savedUrl);
    expect(wire.sent).toHaveLength(0);
    await authenticate(freshPage);
    const panel = freshPage.getByRole("region", {
      name: "Open saved conversation",
    });
    await expect(panel).toBeVisible();
    await expect(panel).toContainText(reference[0]!);
    await expect(panel).toContainText(FIXTURE_ORIGIN);
    expect(wire.calls("session/open")).toHaveLength(0);
    expect(new URL(freshPage.url()).searchParams.get("s")).toBe(key);

    await panel
      .getByRole("button", { name: "Open conversation", exact: true })
      .click();
    await expect(panel).toHaveCount(0);
    await expect(freshPage.locator(".markdown-body").first()).toBeVisible();
    await expect(
      freshPage.getByRole("button", { name: "Copy code block" }),
    ).toBeVisible();
    expect(await freshPage.locator(".markdown-body").allTextContents()).toEqual(
      originalTranscript,
    );
    expect(wire.calls("session/open").map((call) => call.params)).toEqual([
      { session_id: reference[2], profile_id: reference[1], cwd: reference[0] },
    ]);
    expect(wire.calls("turn/start")).toHaveLength(0);
    expect(new URL(freshPage.url()).searchParams.get("s")).toBe(key);
  } finally {
    await freshPage.close();
  }
});

test("remote control refuses a pasted conversation link with a different workspace before loading history", async ({
  page,
}) => {
  const wire = observeFrames(page);
  await interceptRequests(page, undefined, (reply, request) => {
    if (request?.method === "session/open" && reply.result?.opened)
      reply.result.opened.workspace_root = "/workspace/unrelated";
  });
  await connect(page, "/?view=remote");
  const link = new URL(page.url());
  link.searchParams.set("s", JSON.stringify(SAVED_REFERENCE));
  await page.getByText("Open a conversation link", { exact: true }).click();
  await page.getByLabel("Conversation link", { exact: true }).fill(link.href);
  await page.getByRole("button", { name: /^Open$/ }).click();
  const panel = page.getByRole("region", { name: "Open saved conversation" });
  await panel
    .getByRole("button", { name: "Open conversation", exact: true })
    .click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(messageBox(page)).toHaveCount(0);
  expect(wire.calls("session/open")).toHaveLength(1);
  expect(wire.calls("session/hydrate")).toHaveLength(0);
  expect(new URL(page.url()).searchParams.get("s")).toBe(
    JSON.stringify(SAVED_REFERENCE),
  );
});

test("a dispatch link survives restoring the active conversation", async ({
  page,
}) => {
  await startSession(page, SAVED_REFERENCE[0]);
  await page.route("**/api/swarm/dispatches", (route) =>
    route.fulfill({ status: 503 }),
  );
  await page.getByRole("button", { name: "Swarm orchestration" }).click();
  const url = new URL(page.url());
  url.searchParams.set("swarm", "running-1");
  await page.goto(url.href);
  await expect(
    page.getByText("Swarm is unavailable on this server."),
  ).toBeVisible();
  await expect(page.getByText("running-1", { exact: true })).toBeVisible();
});
