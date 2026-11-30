import { expect, test } from "@playwright/test";

import { connectAndStartWorkspace } from "./fixture-session";

/**
 * Help (N11a-F02): a visible Help button opens the help on a desktop and from
 * the phone drawer, without a keyboard. It explains getting files back, keeps
 * the `?` shortcut outside the message box, and returns focus to its opener.
 */
test("Help opens from the sidebar on desktop and phone and returns focus", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, "/srv/work/help");
  const dialog = page.getByRole("dialog", { name: "Help" });
  const help = page
    .getByRole("complementary", { name: "Product navigation" })
    .getByRole("button", { name: "Help", exact: true });

  // In the message box `?` is text, not a shortcut.
  const composer = page.locator(".composer textarea");
  await composer.press("?");
  await expect(composer).toHaveValue("?");
  await expect(dialog).toHaveCount(0);

  await help.click();
  await expect(
    dialog.getByRole("heading", { name: "Get files back" }),
  ).toBeVisible();
  await expect(dialog.getByText(/^Attach files with Files/)).toBeVisible();
  // Chat is off in this browser, so the help does not describe it.
  await expect(dialog.getByText("Allow file outputs")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(help).toBeFocused();

  // Desktop Help points at "Files" in the message box, which opens the file chooser.
  const desktopChooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Attach files", exact: true }).click();
  await desktopChooser;

  // Outside a text field `?` opens the same help.
  await help.press("?");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close help" }).click();
  await expect(dialog).toHaveCount(0);

  // The header carries its own visible Help entry beside the panel (N15);
  // closing returns focus to that button and never touches the composer.
  await composer.fill("draft keeps typed");
  const headerHelp = page
    .locator(".header-actions")
    .getByRole("button", { name: "Help", exact: true });
  await headerHelp.click();
  await expect(dialog).toBeVisible();
  await expect(composer).toHaveValue("draft keeps typed");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(headerHelp).toBeFocused();
  await composer.fill("");

  // A phone opens it from the drawer, above it, and goes back to the drawer.
  await page.addInitScript(() =>
    localStorage.setItem("octoscode-web.two-modes", "on"),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole("button", { name: "Open sessions" }).click();
  const drawer = page.getByRole("dialog", { name: "Sessions and workspaces" });
  const drawerHelp = drawer.getByRole("button", { name: "Help", exact: true });
  await drawerHelp.click();
  await expect(dialog.getByText("Allow file outputs")).toBeVisible();
  // T-0769: phone Help directs to "+" → "Attach files", not desktop "Files".
  await expect(
    dialog.getByText(
      /^To attach files, select \+ in the message box and choose Attach files/,
    ),
  ).toBeVisible();
  await expect(dialog.getByText(/^Attach files with Files/)).toHaveCount(0);
  await expect(dialog).toBeInViewport();
  await dialog.getByRole("button", { name: "Close help" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await expect(drawerHelp).toBeFocused();

  // The phone header's actions menu carries the same entry (N15), visible
  // without knowing the drawer; closing Help returns to the menu trigger.
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  const actionsTrigger = page
    .locator(".header-actions")
    .getByRole("button", { name: "More actions", exact: true });
  await actionsTrigger.click();
  const menuHelp = page
    .getByRole("menu", { name: "Conversation actions" })
    .getByRole("menuitem", { name: "Help", exact: true });
  await menuHelp.click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeInViewport();
  await dialog.getByRole("button", { name: "Close help" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(actionsTrigger).toBeFocused();

  // Follow the phone Help instruction back in the composer: "+" → "Attach files"
  // opens the real file chooser.
  await page
    .getByRole("button", { name: /^(Add skills or files|Attach files)$/ })
    .click();
  const chooserPromise = page.waitForEvent("filechooser");
  await page
    .getByRole("menuitem", { name: "Attach files", exact: true })
    .click();
  await chooserPromise;
  // No horizontal overflow from the added header control.
  await expect(page.locator("html")).toHaveJSProperty("clientWidth", 390);
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth),
  ).resolves.toBe(390);
});

/**
 * What's new (N74): a browser that used the app before is pointed at the new
 * notes once, beside Help; the panel opens each item where it lives, and
 * Settings reopens it. A reload does not point it out again.
 */
test("What's new is pointed out once and opens each item where it lives", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("octoscode-web:search-case-sensitive", "0"),
  );
  await connectAndStartWorkspace(page, "/srv/work/whats-new");
  const header = page.locator(".header-actions");
  const hint = header.getByRole("button", { name: "What's new" });
  const panel = page.getByRole("dialog", { name: "What's new" });
  await hint.click();
  await expect(
    panel.getByRole("button", { name: /^Go there: / }),
  ).not.toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(hint).toHaveCount(0);
  await expect(
    header.getByRole("button", { name: "Help", exact: true }),
  ).toBeFocused();

  await page
    .getByRole("button", { name: "Settings", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Show what's new" }).click();
  await panel
    .getByRole("button", {
      name: "Go there: Text size, density and settings search",
    })
    .click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('[data-setting="text-size"]')).toBeFocused();

  await page.reload();
  await expect(page.getByPlaceholder(/^Ask Octos/)).toBeVisible();
  await expect(hint).toHaveCount(0);
});
