import { expect, test, type Page } from "@playwright/test";
import {
  messageBox,
  FIXTURE_TOKEN,
  openLink,
  startSession,
} from "./fixture-session";
import { openSettings } from "./sessions";

const TAB_KEY = "octoscode-web.tab-connection.v3";

const STORAGE_WORKSPACE = "/workspace/storage-check";

async function warnsOnLeave(page: Page) {
  return page.evaluate(() => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
}

test("closed-tab drafts restore only for the authenticated principal and Forget clears that principal", async ({
  page,
  context,
}) => {
  await startSession(page, STORAGE_WORKSPACE);
  const input = messageBox(page);
  await input.fill("First session, owner A");
  const firstUrl = page.url();
  const second = await context.newPage();
  await startSession(second, STORAGE_WORKSPACE);
  await messageBox(second).fill("Second session, owner A");
  const secondUrl = second.url();
  await input.fill("Updated first session, owner A");
  await expect.poll(() => warnsOnLeave(page)).toBe(false);
  await expect.poll(() => warnsOnLeave(second)).toBe(false);
  await page.close();
  await second.close();

  const ownerA = "remember-this-tab-token";
  const ownerB = "forget-me-token";
  const reopen = async (url: string, draft: string, token?: string) => {
    const tab = await context.newPage();
    await openLink(tab, url, token);
    await expect(messageBox(tab)).toHaveValue(draft);
    return tab;
  };
  const restored = await reopen(
    firstUrl,
    "Updated first session, owner A",
    ownerA,
  );
  const otherOwner = await reopen(secondUrl, "", ownerB);
  await messageBox(otherOwner).fill("Same session, owner B");
  await expect.poll(() => warnsOnLeave(otherOwner)).toBe(false);

  const otherSession = await reopen(secondUrl, "Second session, owner A");
  const settings = await openSettings(restored);
  await settings
    .getByRole("button", { name: "Disconnect", exact: true })
    .click();
  await expect(
    restored.getByRole("heading", { name: "Connect to Octos" }),
  ).toBeVisible();
  await restored.reload();
  await restored
    .getByRole("button", { name: "Forget saved connection", exact: true })
    .click();
  await otherSession.close();
  await otherOwner.close();
  await reopen(firstUrl, "");
  const retained = await reopen(secondUrl, "Same session, owner B", ownerB);
  const durable = await retained.evaluate(() => JSON.stringify(localStorage));
  for (const omitted of [FIXTURE_TOKEN, ownerA, ownerB, TAB_KEY, "owner A"]) {
    expect(durable).not.toContain(omitted);
  }
});
