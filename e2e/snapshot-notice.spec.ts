import { expect, test } from "@playwright/test";
import { connectAndStartWorkspace, startSession } from "./fixture-session";
import { observeSent } from "./turn-observers";

const note = (page: import("@playwright/test").Page) =>
  page.getByText("no undo point", { exact: false });

test("a snapshots-off writable Code session shows one dismissible no-undo note before its first change", async ({
  page,
}) => {
  const starts = observeSent(page, "turn/start");
  await startSession(page, "/srv/work/snapshot-notice-off");
  const composer = page.getByRole("textbox", { name: "Message Octos" });
  await expect(note(page)).toBeVisible();

  // Non-modal: it never blocks or replays the first turn.
  await composer.fill("say exactly OK");
  await composer.press("Enter");
  await expect.poll(() => starts().length).toBe(1);
  await expect(note(page)).toBeVisible();

  // The entry reuses the Help surface and says honestly where the switch is.
  await page.getByRole("button", { name: "How to turn them on" }).click();
  await expect(page.getByRole("dialog", { name: "Help" })).toBeVisible();
  await expect(
    page.getByText(/set snapshots\.enabled to true.*restart octos serve/),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Help" })).toHaveCount(0);

  // One dismissal per session survives a reload; nothing resends.
  await page.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(note(page)).toHaveCount(0);
  await page.reload();
  await expect(composer).toBeEnabled();
  await expect(note(page)).toHaveCount(0);
  expect(starts()).toHaveLength(1);
});

test("no note when snapshots are on, and none for a read-only session", async ({
  page,
}) => {
  // Snapshots on for this workspace: no note at all.
  await startSession(page, "/srv/work/turn-undo-on");
  const composer = page.getByRole("textbox", { name: "Message Octos" });
  await expect(composer).toBeEnabled();
  await expect(note(page)).toHaveCount(0);

  // Launch default read_only: a new session in a snapshots-off folder must
  // not claim it will change files.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("region", { name: "Defaults", exact: true })
    .locator('[data-defaults-field="permission-mode"]')
    .getByRole("combobox")
    .selectOption("read_only");
  await page.keyboard.press("Escape");
  const sidebar = page.locator("aside");
  const name = "turn-undo-on";
  await sidebar
    .locator(`[role="treeitem"][aria-label=${JSON.stringify(name)}]`)
    .getByRole("button", { name, exact: true })
    .hover();
  await sidebar
    .locator(`[role="treeitem"][aria-label=${JSON.stringify(name)}]`)
    .getByRole("button", { name: "New session" })
    .click();
  await expect(composer).toBeEnabled();
  await expect(
    page.getByRole("button", { name: /Permission: Read/ }),
  ).toBeVisible();
  await expect(note(page)).toHaveCount(0);
});
