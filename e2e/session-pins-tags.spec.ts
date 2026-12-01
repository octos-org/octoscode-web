import { expect, test } from "@playwright/test";
import { connectAndStartWorkspace } from "./fixture-session";
import { newSessionIn, productNavigation } from "./sessions";

test("pins, tags, filters, persists across reload, and clears on Forget", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, "/srv/work/pins-tags");
  const nav = productNavigation(page);
  const rows = nav.locator('[role="treeitem"][data-session-id]');
  await page.locator(".composer textarea").fill("Alpha baseline");
  await page.locator(".send-button").click();
  await expect(
    nav.getByRole("treeitem", { name: /Alpha baseline/ }),
  ).toBeVisible();

  await newSessionIn(nav, "pins-tags");
  await page.locator(".composer textarea").fill("Beta recent");
  await page.locator(".send-button").click();
  await expect(
    nav.getByRole("treeitem", { name: /Beta recent/ }),
  ).toBeVisible();

  const alpha = nav.getByRole("treeitem", { name: /Alpha baseline/ });
  await alpha.getByRole("button", { name: /More actions/ }).click();
  await page.getByRole("menuitem", { name: "Pin", exact: true }).click();
  await expect(alpha).toHaveAttribute("data-pinned", "true");
  await expect(rows.first()).toContainText("Alpha baseline");

  await alpha.getByRole("button", { name: /More actions/ }).click();
  await page.getByRole("menuitem", { name: "Tags…", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Manage tags" });
  await dialog.getByLabel("New tag name").fill("release");
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await dialog.getByLabel("New tag name").fill("temp");
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await dialog.getByRole("button", { name: "Edit tag release" }).click();
  await dialog.getByLabel("Edit tag release").fill("ship");
  await dialog.getByLabel("Edit tag release").press("Enter");
  await dialog.getByRole("button", { name: "Remove tag temp" }).click();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  const filters = nav.getByRole("group", { name: "Filter sessions by tag" });
  await filters.getByRole("button", { name: "ship", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await filters.getByRole("button", { name: "All", exact: true }).click();
  await expect(rows).toHaveCount(2);

  await page.reload();
  await expect(rows.first()).toHaveAttribute("data-pinned", "true");
  await expect(
    nav.getByRole("button", { name: "ship", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Forget server" }).click();
  await expect(
    page.getByRole("heading", { name: "Connect to Octos" }),
  ).toBeVisible();
  const left = await page.evaluate(() =>
    Object.keys(localStorage).filter((k) =>
      k.startsWith("octoscode-web.session-organization.v1:"),
    ),
  );
  expect(left).toEqual([]);
});
