import { fixtureCommand } from "./fixture-controls";
import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_ORIGIN, connectionForm } from "./fixture-session";
import { openSettings } from "./sessions";

/**
 * WEB-PAIRING-CONTRACT-5100 §Client — opening the web client from the link the
 * server prints. The resulting credential stays within this browser tab.
 */
const link =
  "/?" + new URLSearchParams({ octos: FIXTURE_ORIGIN, pair: "R7K2QPX9" });
const tokenBox = (page: Page) => connectionForm(page).token;
const workspaceGate = (page: Page) => page.getByLabel("Server workspace path");

test.afterEach(async ({ request }) => {
  await fixtureCommand(request, "pair/reset?mode=fresh");
});

test("the paired token survives only this tab until Forget", async ({
  page,
  context,
  request,
}) => {
  await fixtureCommand(request, "pair/reset?mode=fresh");
  await page.goto(link);
  await expect(workspaceGate(page)).toBeVisible();

  // Same tab: a reload does not ask again.
  await page.reload();
  await expect(workspaceGate(page)).toBeVisible();
  await expect(tokenBox(page)).toHaveCount(0);

  // A fresh tab has no credential, even while the paired tab remains open.
  const second = await context.newPage();
  await second.goto("/");
  await expect(tokenBox(second)).toBeVisible();
  await expect(tokenBox(second)).toHaveValue("");
  await second.close();

  // Forget removes the tab-scoped credential.
  const settings = await openSettings(page);
  await settings
    .getByRole("button", { name: "Forget server", exact: true })
    .click();
  // prettier-ignore
  await expect(connectionForm(page).heading).toBeVisible();
  await expect(tokenBox(page)).toHaveValue("");
  await page.reload();
  await expect(tokenBox(page)).toBeVisible();
  await expect(tokenBox(page)).toHaveValue("");
});
