import { expect, test, type Page } from "@playwright/test";

import { submitWithEnter, connect, connectZh } from "./fixture-session";

const folder = "/tmp/t0924-nomodel";
async function launchWithoutModel(
  page: Page,
  pathLabel: string,
  settingsLabel: string,
) {
  const path = page.getByLabel(pathLabel);
  await submitWithEnter(path, folder);
  const alert = page.getByRole("alert");
  await expect(alert).toContainText(
    "requires the routed profile to have an LLM selection",
  );
  const action = alert.getByRole("button", { name: settingsLabel });
  await expect(action).toBeVisible();
  return { path, action };
}

// T-0924: a launch that fails with Core's "configured model" not_found (the
// profile was saved without a model after a timed-out first test) offers a
// direct path into Models settings, keeping the picked folder underneath.
test("no-model launch failure offers Open model settings (T-0924)", async ({
  page,
}) => {
  await connect(page);
  const { path, action } = await launchWithoutModel(
    page,
    "Server workspace path",
    "Open model settings",
  );
  await action.click();

  // Models settings opens; the picker's folder input kept the user's choice.
  const settings = page.getByRole("dialog");
  await expect(settings).toBeVisible();
  await expect(
    settings.getByRole("button", { name: /^Models$/ }),
  ).toBeVisible();
  await expect(path).toHaveValue(folder);
  await page.keyboard.press("Escape");
  await expect(settings).toBeHidden();
});

test.describe("zh", () => {
  test.use({ locale: "zh-CN", viewport: { width: 390, height: 844 } });
  test("390px zh failure shows the settings action (T-0924)", async ({
    page,
  }) => {
    await connectZh(page);
    await launchWithoutModel(page, "服务器工作区路径", "打开模型设置");
  });
});
