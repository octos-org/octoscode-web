import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { connectAndStartWorkspace } from "./fixture-session";
import { productNavigation } from "./sessions";

test("exports, previews merge/replace, applies live, and undoes (N94)", async ({
  page,
  browser,
}) => {
  await connectAndStartWorkspace(page, "/srv/work/n94-transfer");
  const box = page.getByRole("textbox", { name: "Message Octos" });
  await box.fill("Weekly release summary");
  await box.press("Enter");
  await page.getByRole("button", { name: "Save as my template" }).click();
  const tpl = page.getByRole("dialog", { name: "Save as my template" });
  await tpl.getByRole("textbox", { name: "Name" }).fill("Release brief");
  await tpl.getByRole("button", { name: "Save template" }).click();
  const row = productNavigation(page).getByRole("treeitem", {
    name: /Weekly release summary/,
  });
  await row.getByRole("button", { name: /More actions/ }).click();
  await page.getByRole("menuitem", { name: "Pin", exact: true }).click();
  await row.getByRole("button", { name: /More actions/ }).click();
  await page.getByRole("menuitem", { name: "Tags…", exact: true }).click();
  const td = page.getByRole("dialog", { name: "Manage tags" });
  await td.getByLabel("New tag name").fill("release");
  await td.getByRole("button", { name: "Add", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("radio", { name: "Dark" }).check();
  await page.locator('[data-setting="theme"]').selectOption("slate");
  await page.locator('[data-setting="density"]').selectOption("compact");
  await page.locator('[data-setting="vim"]').check();
  await page.getByRole("button", { name: "Save browser preferences" }).click();
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export preferences" }).click(),
  ]);
  const file = (await dl.path())!;
  const raw = fs.readFileSync(file, "utf8");
  expect(raw).toContain("octoscode.web.preferences-bundle.v1");
  expect(raw).not.toContain("tab-scoped-e2e-token");
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await connectAndStartWorkspace(p2, "/srv/work/n94-transfer");
  await p2.getByRole("button", { name: "Settings", exact: true }).click();
  await p2.getByLabel("Choose preferences file").setInputFiles(file);
  const dlg = p2.getByRole("dialog", { name: "Preview preferences import" });
  await expect(dlg).toBeVisible();
  await dlg.getByRole("radio", { name: /Replace/ }).check();
  await dlg.getByRole("radio", { name: /Merge/ }).check();
  await dlg.getByRole("button", { name: "Confirm import" }).click();
  const root = p2.locator("html");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(root).toHaveAttribute("data-display-theme", "slate");
  await expect(root).toHaveAttribute("data-density", "compact");
  await expect(p2.locator('[data-setting="vim"]')).toBeChecked();
  await p2.getByRole("button", { name: "Undo import" }).click();
  await expect(root).toHaveAttribute("data-display-theme", "terminal");
  await ctx2.close();
});

test("reads the account’s old home and adopts only its language", async ({
  page,
}) => {
  const requests: string[] = [];
  const home = {
    settings: { city: "Taipei", clock_format: "24h", lang: "zh" },
    events: [{ title: "Sample calendar entry" }],
  };
  await page.route("**/api/my/profile", async (route) => {
    requests.push(route.request().method());
    await route.fulfill({ json: { id: "alice", config: { home } } });
  });
  await connectAndStartWorkspace(page, "/srv/work/home-settings");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByText("Previous home settings", { exact: true }).click();
  await expect(page.getByText("Taipei", { exact: true })).toBeVisible();
  await page.getByText("All original home settings").click();
  await expect(
    page.locator("pre").filter({ hasText: "Sample calendar entry" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Use this language in browser preferences" })
    .click();
  await expect(page.locator('[data-setting="language"]')).toHaveValue("zh");
  await page
    .getByRole("button", { name: "保存浏览器偏好设置", exact: true })
    .click();
  const saved = await page.evaluate(() => JSON.stringify(localStorage));
  expect(saved).not.toContain("Sample calendar entry");
  expect(requests).toEqual(["GET"]);
});
