import { expect, test } from "@playwright/test";
import { FIXTURE_ORIGIN, startSession } from "./fixture-session";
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
  const settings = await openSettings(page);
  await expect(settings.getByRole("button", { name: "Models" })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Users" })).toHaveCount(0);
  await settings
    .getByRole("searchbox", { name: "Search settings" })
    .fill("audit");
  await expect(settings.getByText("No matching settings")).toBeVisible();
});

test("an administrator manages accounts, reads the audit log and replaces the admin token", async ({
  page,
}) => {
  await startSession(page, WORKSPACE, "admin-e2e-token");
  const settings = await openSettings(page, "Users");
  const accounts = settings.getByRole("list", { name: "Accounts" });
  const invitations = settings.getByRole("list", { name: "Invitations" });
  await settings.getByLabel("Email address").fill("li@example.com");
  await settings.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(invitations).toContainText("li@example.com");
  await settings.getByLabel("Email address").fill("li@example.com");
  await settings.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(settings.getByRole("alert")).toContainText("already invited");
  await expect(settings.getByLabel("Email address")).toHaveValue(
    "li@example.com",
  );

  const wang = accounts
    .getByRole("listitem")
    .filter({ hasText: "wang@example.com" });
  await wang.getByLabel("Role of wang@example.com").selectOption("admin");
  await expect(wang.getByLabel("Role of wang@example.com")).toHaveValue(
    "admin",
  );
  await wang.getByRole("button", { name: "Delete…" }).click();
  await expect(wang.getByRole("checkbox")).toBeChecked();
  await wang.getByRole("button", { name: "Delete account" }).click();
  await expect(accounts).not.toContainText("wang@example.com");
  await expect(invitations).not.toContainText("wang@example.com");

  // Core records the invitation and the deletion, not the role change.
  await settings.getByRole("button", { name: "Audit log" }).click();
  const audit = settings.getByRole("list", { name: "Audit entries" });
  await expect(audit.getByRole("listitem")).toHaveCount(3);
  await settings.getByLabel("Action").fill("user.delete");
  await settings.getByRole("button", { name: "Filter" }).click();
  await expect(audit.getByRole("listitem")).toHaveCount(1);

  await settings.getByRole("button", { name: "Server metrics" }).click();
  await expect(settings.getByText("fixture-host")).toBeVisible();
  await settings.getByLabel("Show the busiest processes").check();
  await expect(settings.getByRole("cell", { name: "4242" })).toBeVisible();

  // The old token stops working at once, so this tab must reconnect with the
  // new one and keep it across a reload.
  await settings.getByRole("button", { name: "Server setup" }).click();
  await settings.getByLabel("New admin token").fill("rotated-e2e-token");
  await settings.getByLabel("Type it again").fill("rotated-e2e-token");
  await settings.getByRole("button", { name: "Replace admin token" }).click();
  await expect(
    settings.getByText(/This browser now connects with the new one/),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Message Octos" }),
  ).toBeEnabled();
  await expect(
    (await openSettings(page)).getByRole("button", { name: "Users" }),
  ).toBeVisible();

  await settings.getByRole("button", { name: "Server setup" }).click();
  await settings.getByRole("button", { name: "Mark setup done" }).click();
  await settings
    .getByRole("button", { name: "Create a separate profile" })
    .click();
  await settings.getByLabel("Profile ID", { exact: true }).fill("office-bot");
  await settings.getByLabel("Profile name").fill("Office bot");
  await settings
    .getByRole("button", { name: "Create profile", exact: true })
    .click();
  await expect(settings.getByText("Created profile office-bot.")).toBeVisible();
  await page.reload();
  const setup = await openSettings(page, "Server setup");
  await setup.getByText("Existing profiles", { exact: true }).click();
  await expect(
    setup.getByRole("listitem").filter({ hasText: "office-bot" }),
  ).toContainText("Office bot");
});

test("an invited person signs in with a code sent to their email", async ({
  page,
  request,
}) => {
  await request.post(`${FIXTURE_ORIGIN}/__test__/admin/reset?email_login=1`);
  await page.goto("/");
  await page.getByLabel("Server origin").fill(FIXTURE_ORIGIN);
  await page
    .getByRole("button", {
      name: "Sign in with a code sent to your email instead",
    })
    .click();
  await page.getByLabel("Email address").fill("wang@example.com");
  await page.getByRole("button", { name: "Email me a code" }).click();
  const code = page.getByLabel("Code from the email");
  await code.fill("000000");
  await code.press("Enter");
  await expect(page.getByRole("alert")).toContainText("wrong or has expired");
  await code.fill("424242");
  await page.getByRole("button", { name: "Sign in with the code" }).click();
  await expect(
    page.getByRole("region", { name: /Choose a workspace|Add workspace/ }),
  ).toBeVisible();
});
