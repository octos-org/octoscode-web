import { expect, test } from "@playwright/test";
import { FIXTURE_ORIGIN, messageBox, startSession } from "./fixture-session";
import { openSettings } from "./sessions";

// T-0909: the former Core dashboard, inside Settings for administrators only.
const WORKSPACE = "/workspace/administration-e2e";

test.beforeEach(async ({ request }) => {
  await request.post(`${FIXTURE_ORIGIN}/__test__/admin/reset`);
});

test("hides Administration from an account Core does not call an administrator", async ({
  page,
}) => {
  await startSession(page, WORKSPACE);
  await page.goto("/admin/audit?token=ignored#token=ignored");
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/(?:\?s=[^&#]+)?$/);
  const settings = await openSettings(page);
  await expect(settings.getByRole("button", { name: "Models" })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Users" })).toHaveCount(0);
  await settings.getByRole("searchbox").fill("audit");
  await expect(settings.getByText("No matching settings")).toBeVisible();
});

test("an administrator manages accounts and deletes a selected user", async ({
  page,
}) => {
  await startSession(page, WORKSPACE, "admin-e2e-token");
  await page.goto("/admin/users");
  const settings = page.getByRole("dialog", { name: "Settings" });
  const accounts = settings.getByRole("list", { name: "Accounts" });

  const role = accounts.getByLabel("Role of wang@example.com");
  await role.selectOption("admin");
  await expect(role).toHaveValue("admin");
  await settings.getByLabel("Filter by role").selectOption("admin");
  page.once("dialog", (dialog) => dialog.accept());
  await accounts.getByRole("button", { name: "Delete…" }).first().click();
  await expect(accounts).not.toContainText("wang@example.com");
  await page.keyboard.press("Escape");
  await expect(messageBox(page)).toBeEnabled();
});
