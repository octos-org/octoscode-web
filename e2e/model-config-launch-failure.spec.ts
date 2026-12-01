import { expect, test } from "@playwright/test";

import { connectAndStartWorkspace, FIXTURE_ORIGIN } from "./fixture-session";

// T-0924: a launch that fails with Core's "configured model" not_found (the
// profile was saved without a model after a timed-out first test) offers a
// direct path into Models settings, keeping the picked folder underneath.
test("no-model launch failure offers Open model settings (T-0924)", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Server origin").fill(FIXTURE_ORIGIN);
  await page
    .getByLabel("Access token", { exact: true })
    .fill("tab-scoped-e2e-token");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  const path = page.getByLabel("Server workspace path");
  await path.fill("/tmp/t0924-nomodel");
  await path.press("Enter");

  // The raw protocol reason stays visible; the recovery action sits beside it.
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("configured model not found");
  await expect(
    alert.getByRole("button", { name: "Open model settings" }),
  ).toBeVisible();
  await alert.getByRole("button", { name: "Open model settings" }).click();

  // Models settings opens; the picker's folder input kept the user's choice.
  const settings = page.getByRole("dialog");
  await expect(settings).toBeVisible();
  await expect(
    settings.getByRole("button", { name: /^Models$/ }),
  ).toBeVisible();
  await expect(path).toHaveValue("/tmp/t0924-nomodel");
  await page.keyboard.press("Escape");
  await expect(settings).toBeHidden();
});

test.describe("zh", () => {
  test.use({ locale: "zh-CN", viewport: { width: 390, height: 844 } });
  test("390px zh failure shows the settings action (T-0924)", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByLabel("服务器地址").fill(FIXTURE_ORIGIN);
    await page
      .getByLabel("访问令牌", { exact: true })
      .fill("tab-scoped-e2e-token");
    await page.getByRole("button", { name: "连接", exact: true }).click();
    const path = page.getByLabel("服务器工作区路径");
    await path.fill("/tmp/t0924-nomodel");
    await path.press("Enter");
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("configured model not found");
    await expect(
      alert.getByRole("button", { name: "打开模型设置" }),
    ).toBeVisible();
  });
});
