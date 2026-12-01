import {
  deliverFile,
  connectAndStartWorkspace,
  openSessionId,
} from "./fixture-session";
import { fixtureState } from "./fixture-controls";
import { expect, test } from "@playwright/test";

// N84: two deliveries of the same path offer a version compare. Text shows
// real line changes; CSV locates cells; other kinds list size and download.
test("compares two delivered versions of the same file (N84)", async ({
  page,
  request,
}) => {
  await connectAndStartWorkspace(page, `/workspace/n84-${Date.now()}`);
  const sessionId = await openSessionId(page);
  const reads = async (name: string) =>
    (
      await fixtureState(
        request,
        `files-reads?name=${encodeURIComponent(name)}`,
      )
    ).reads as number;
  const deliver = async (name: string, body: string) => {
    const before = await reads(name);
    await deliverFile(request, sessionId, name, { body });
    // Wait until the app has captured this version's bytes (N84 shelf).
    await expect.poll(() => reads(name)).toBeGreaterThan(before);
  };
  await deliver("report.md", "first\nkeep\nold tail");
  await deliver("report.md", "first\nkeep\nnew tail");

  await page
    .locator('[data-attachment="report.md"]')
    .last()
    .getByRole("button", { name: "Compare versions of report.md" })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Compare delivered versions of report.md",
  });
  await expect(dialog.getByLabel("Older version")).toBeVisible();
  await expect(dialog.getByLabel("Newer version")).toBeVisible();
  await expect(dialog.locator('[data-diff="remove"]')).toHaveText(/old tail/);
  await expect(dialog.locator('[data-diff="add"]')).toHaveText(/new tail/);
  await dialog.getByRole("button", { name: "Swap versions" }).click();
  await expect(dialog.locator('[data-diff="remove"]')).toHaveText(/new tail/);
  await page.keyboard.press("Escape");

  await deliver("sales.csv", "name,qty\napples,2");
  await deliver("sales.csv", "name,qty\napples,5");
  await page
    .locator('[data-attachment="sales.csv"]')
    .last()
    .getByRole("button", { name: "Compare versions of sales.csv" })
    .click();
  const csvDialog = page.getByRole("dialog", {
    name: "Compare delivered versions of sales.csv",
  });
  await expect(csvDialog.getByText("R2C2")).toBeVisible();
  await expect(csvDialog.getByText("2", { exact: true })).toBeVisible();
  await expect(csvDialog.getByText("5", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");

  await deliverFile(request, sessionId, "chart.png");
  await deliverFile(request, sessionId, "chart.png");
  await page
    .locator('[data-attachment="chart.png"]')
    .last()
    .getByRole("button", { name: "Compare versions of chart.png" })
    .click();
  const pngDialog = page.getByRole("dialog", {
    name: "Compare delivered versions of chart.png",
  });
  await expect(
    pngDialog.getByRole("button", { name: "Download older" }),
  ).toBeVisible();
  await expect(
    pngDialog.getByRole("button", { name: "Download newer" }),
  ).toBeVisible();
  await expect(pngDialog.locator("[data-diff]")).toHaveCount(0);
});
