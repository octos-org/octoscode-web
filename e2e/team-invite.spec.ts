import { expect, test, type Page } from "@playwright/test";
import { authenticate, messageBox, startSession } from "./fixture-session";
import { paper, teamRoute } from "./team-fixture";

// prettier-ignore
const dialog = (page: Page) => page.getByRole("dialog", { name: "Team invitation" });
// prettier-ignore
test("an accepted reviewer can preview and download the shared report", async ({ page }) => {
  await teamRoute(page, { reports: true, seat: "reviewer" });
  await page.goto("/?invite=tk-secret-1");
  await expect(page).not.toHaveURL(/invite=/);
  await authenticate(page);
  await expect(dialog(page)).toContainText("Join Reports as read-only reviewer?");
  await expect(dialog(page)).toContainText("expires");
  await dialog(page).getByRole("button", { name: "Accept invitation" }).click();
  await expect(dialog(page)).not.toBeVisible();
  const shared = page.getByRole("dialog", { name: "Shared workspaces" });
  await expect(shared.getByText("Reviewer seat")).toBeVisible();
  await expect(shared.getByRole("button", { name: "Open in Code" })).toHaveCount(0);
  await shared.getByRole("button", { name: "report.md" }).press("Enter");
  await expect(shared.getByText(paper)).toBeVisible();
  const download = page.waitForEvent("download");
  await shared.getByRole("button", { name: "Download", exact: true }).press("Enter");
  expect((await download).suggestedFilename()).toBe("report.md");
});
// prettier-ignore
test("forwarded, expired, revoked and used invitations cannot be accepted", async ({ page }) => {
  for (const [state, message] of [
    ["wrong_account", "sent to a different account"], ["expired", "has expired"],
    ["revoked", "revoked by the owner"], ["accepted", "already belong"],
  ] as const) {
    const other = await page.context().newPage();
    await teamRoute(other, { preview: { state } });
    await other.goto("/?invite=tk-x");
    await authenticate(other);
    await expect(dialog(other)).toContainText(message);
    await expect(dialog(other).getByRole("button", { name: "Accept invitation" })).toHaveCount(0);
    await other.close();
  }
});
// prettier-ignore
test("old Core and an ungranted account show no shared content", async ({ page }) => {
  await teamRoute(page, { advertise: false });
  await page.goto("/?invite=tk-old");
  await authenticate(page);
  await expect(dialog(page)).toContainText("does not support team workspaces");
  await expect(dialog(page).getByRole("button", { name: "Accept invitation" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Shared workspaces" })).toHaveCount(0);
  const other = await page.context().newPage();
  const requests = await teamRoute(other, { reports: "missing" });
  await other.goto("/?teamWorkspace=w1&report=report.md");
  await authenticate(other, "forget-me-token");
  await expect(other.getByRole("dialog", { name: "Shared workspaces" }).getByRole("alert")).toContainText("don’t have access");
  await expect(other.getByText("report.md")).toHaveCount(0);
  expect(requests).toEqual([]);
  await other.close();
});
// prettier-ignore
test("reviewer seat: chip, read-only composer; editor seat keeps it live", async ({ page }) => {
  await teamRoute(page, { seat: "reviewer" });
  await page.goto("/");
  await authenticate(page);
  const manual = page.getByRole("button", { name: "Enter path manually" });
  const path = page.getByLabel("Server workspace path");
  await expect(manual.or(path).first()).toBeVisible();
  if (await manual.isVisible()) await manual.click();
  await path.fill("/workspace/reports");
  await path.press("Enter");
  await expect(page.locator(".team-seat-chip")).toHaveText("Reviewer seat");
  await expect(page.getByText("read-only reviewer seat in this workspace")).toBeVisible();
  await expect(messageBox(page)).toHaveCount(0);
  const other = await page.context().browser()!.newContext();
  const editor = await other.newPage();
  await teamRoute(editor, { seat: "editor" });
  await startSession(editor, "/workspace/reports");
  await expect(editor.locator(".team-seat-chip")).toHaveText("Editor seat");
  await expect(messageBox(editor)).toBeEnabled();
  await other.close();
});
