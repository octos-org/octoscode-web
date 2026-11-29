import { expect, test, type Page } from "@playwright/test";
import {
  FIXTURE_ORIGIN,
  sessionPanelToggle,
  startSession,
} from "./fixture-session";

/**
 * N14/T-0768: the task detail names its state and source in user language —
 * never raw protocol enums — while keeping the byte count and log body.
 */
async function openDetail(page: Page) {
  const panel = page.getByRole("complementary", { name: "Session panel" });
  const dialog = page.getByRole("dialog", {
    name: "Validate product checks",
  });
  await sessionPanelToggle(page).click();
  await panel.getByRole("button", { name: "Validate product checks" }).click();
  await expect(dialog).toBeVisible();
  return dialog;
}

test("task detail shows Running and Task snapshot, keeps bytes and log", async ({
  page,
}) => {
  await startSession(page, `/workspace/task-detail-terms-${Date.now()}`);
  const dialog = await openDetail(page);
  await expect(dialog.getByText("Background task")).toBeVisible();
  // User language, not the raw enum: "Running", never "running"/"RUNNING".
  await expect(dialog.getByText("Running", { exact: true })).toBeVisible();
  await expect(dialog.getByText("running", { exact: true })).toHaveCount(0);
  // The byte count stays; the source reads as a snapshot, not an enum.
  await expect(dialog.getByText(/\d+ bytes · Task snapshot/)).toBeVisible();
  await expect(dialog.getByText("runtime_projection")).toHaveCount(0);
  await expect(dialog.getByText("68 tests passed")).toBeVisible();

  // 390×844: the same detail stays on-screen without horizontal overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeInViewport();
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth),
  ).resolves.toBe(390);
});

test.describe("zh", () => {
  test.use({ locale: "zh-CN" });

  test("任务详情用中文状态与来源，保留字节与日志", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("服务器地址").fill(FIXTURE_ORIGIN);
    await page
      .getByLabel("访问令牌", { exact: true })
      .fill("workspace-browse-e2e-token");
    await page.getByRole("button", { name: "连接", exact: true }).click();
    await page
      .getByRole("button", { name: "使用此文件夹", exact: true })
      .click();
    await expect(
      page.getByRole("textbox", { name: "给 Octos 发消息" }),
    ).toBeEnabled();
    const panel = page.getByRole("complementary", { name: "会话面板" });
    const dialog = page.getByRole("dialog", {
      name: "Validate product checks",
    });
    await page.getByRole("button", { name: /^会话面板/ }).click();
    await panel
      .getByRole("button", { name: "Validate product checks" })
      .click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("后台任务")).toBeVisible();
    await expect(dialog.getByText("运行中", { exact: true })).toBeVisible();
    await expect(dialog.getByText("RUNNING", { exact: true })).toHaveCount(0);
    await expect(dialog.getByText(/字节 · 任务记录快照/)).toBeVisible();
    await expect(dialog.getByText("68 tests passed")).toBeVisible();
  });
});
