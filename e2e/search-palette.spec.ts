import { expect, test } from "@playwright/test";
import {
  connectAndStartWorkspace,
  FIXTURE_ORIGIN,
  openSessionId,
  runFolder,
} from "./fixture-session";
import { composer } from "./sessions";

test("Ctrl+K finds sessions, outputs and settings in one list and lands on each, on desktop and a 390px phone", async ({
  page,
  request,
}) => {
  const alphaPath = runFolder("palette-alpha");
  const betaPath = runFolder("palette-beta");
  await connectAndStartWorkspace(page, alphaPath);
  const alpha = await openSessionId(page);
  const delivered = await request.post(
    `${FIXTURE_ORIGIN}/__test__/deliver-file?session_id=${encodeURIComponent(alpha)}&name=palette-notes.md`,
  );
  expect(delivered.ok()).toBe(true);
  await expect(
    page.locator('[data-attachment="palette-notes.md"]'),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add workspace" }).click();
  const add = page.getByRole("dialog", { name: "Add workspace" });
  await add.getByLabel("Server workspace path").fill(betaPath);
  await add
    .getByRole("button", { name: /^(Add & Start|Start session)$/ })
    .click();
  await expect(page.getByText(betaPath, { exact: true })).toBeVisible();
  const beta = await openSessionId(page);

  const palette = page.getByRole("dialog", { name: "Search and commands" });
  const search = palette.getByRole("combobox");
  const options = palette.getByRole("option");
  await composer(page).focus();
  await page.keyboard.press("Control+k");
  await search.fill("palette-");
  // Both sessions (newest first), then the output; arrows wrap.
  await expect(
    palette.getByRole("group", { name: "Sessions" }).getByRole("option"),
  ).toHaveCount(2);
  await expect(options.nth(0)).toContainText("palette-beta");
  await expect(options.nth(2)).toContainText("palette-notes.md");
  await page.keyboard.press("ArrowUp");
  await expect(options.nth(2)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(palette).toBeHidden();
  await expect.poll(() => openSessionId(page)).toBe(alpha);

  // The output opens in its preview on Recent outputs.
  await page.keyboard.press("Control+k");
  await search.fill("palette-notes");
  await expect(options).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(
    page
      .getByRole("region", { name: "Recent outputs" })
      .getByRole("heading", { name: "palette-notes.md" }),
  ).toBeVisible();

  // A setting opens Settings on that control.
  await page.keyboard.press("Control+k");
  await search.fill("dark");
  await page.keyboard.press("Enter");
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(settings.locator('[data-setting="appearance"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(settings).toBeHidden();

  // Nothing found says so; Escape hands focus back.
  await composer(page).focus();
  await page.keyboard.press("Control+k");
  await search.fill("zzzz-none");
  await expect(palette.getByText("No matching results.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  await expect(composer(page)).toBeFocused();

  // A phone opens it from the drawer; a pick closes the drawer and keeps
  // its focus.
  await page.setViewportSize({ width: 390, height: 844 });
  const fromDrawer = async (query: string) => {
    await page.getByRole("button", { name: "Open sessions" }).click();
    await page.getByRole("button", { name: "Search everything" }).click();
    await search.fill(query);
  };
  await fromDrawer("dark");
  await page.keyboard.press("Enter");
  await expect(settings.locator('[data-setting="appearance"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await fromDrawer("palette-beta");
  await options.first().click();
  await expect.poll(() => openSessionId(page)).toBe(beta);
  await expect(
    page.getByRole("dialog", { name: "Sessions and workspaces" }),
  ).toBeHidden();
});
