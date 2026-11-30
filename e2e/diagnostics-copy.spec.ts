import { expect, test } from "@playwright/test";

import { connectAndStartWorkspace } from "./fixture-session";

const MOCK = "http://127.0.0.1:50080";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("Help and the recovery strip copy a redacted snapshot, no upload (N76)", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, "/srv/work/diagnostics-copy");
  await page
    .getByRole("complementary", { name: "Product navigation" })
    .getByRole("button", { name: "Help", exact: true })
    .click();
  const help = page.getByRole("dialog", { name: "Help" });
  // No upload: the copy is clipboard-only.
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await help.getByRole("button", { name: "Copy diagnostics" }).click();
  await expect(
    help.getByRole("button", { name: "Copied", exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(300);
  expect(
    requests.filter((url) => !url.startsWith(MOCK)),
    "no upload",
  ).toEqual([]);
  const clip = await page.evaluate(() =>
    navigator.clipboard.readText().then((text) => JSON.parse(text)),
  );
  expect(clip.web_version).toBeTruthy();
  expect(clip.user_agent).toContain("Mozilla");
  expect(clip.connection.endpoint).toBe(MOCK);
  expect(clip.connection.status).toBeTruthy();
  const raw = JSON.stringify(clip);
  expect(raw).not.toMatch(/tab-scoped-e2e-token|\/home\//);
  expect(clip.session.session_id).toMatch(/^[\w-]+:api:web-/);
  await page.keyboard.press("Escape");
  // The error strip offers the same entry when the connection drops.
  await page.request.post(`${MOCK}/__test__/disconnect`);
  const banner = page.locator(".recovery-banner");
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Copy diagnostics" }).click();
  await expect(
    banner.getByRole("button", { name: "Copied", exact: true }),
  ).toBeVisible();
  const stripRaw = await page.evaluate(() => navigator.clipboard.readText());
  expect(JSON.parse(stripRaw).connection.endpoint).toBe(MOCK);
});

test.describe("zh", () => {
  test.use({ locale: "zh-CN" });
  test("390px zh help offers the same copy entry with feedback (N76)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() =>
      window.localStorage.setItem("octoscode-web.two-modes", "on"),
    );
    await page.goto("/");
    await page.getByLabel("服务器地址").fill(MOCK);
    await page
      .getByLabel("访问令牌", { exact: true })
      .fill("tab-scoped-e2e-token");
    await page.getByRole("button", { name: "连接", exact: true }).click();
    const path = page.getByLabel("服务器工作区路径");
    await path.fill(`/workspace/t0874-zh-${Date.now()}`);
    await path.press("Enter");
    await page
      .getByRole("textbox", { name: "给 Octos 发消息" })
      .waitFor({ state: "visible" });
    await page.getByRole("button", { name: "更多操作", exact: true }).click();
    await page.getByRole("menuitem", { name: "帮助", exact: true }).click();
    const help = page.getByRole("dialog", { name: "帮助" });
    // Keyboard-only path: Tab through the dialog until the copy button, Enter.
    const copy = help.getByRole("button", { name: "复制诊断信息" });
    for (
      let i = 0;
      i < 40 && !(await copy.evaluate((el) => document.activeElement === el));
      i += 1
    ) {
      await page.keyboard.press("Tab");
    }
    await expect(copy).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      help.getByRole("button", { name: "已复制", exact: true }),
    ).toBeVisible();
    const raw = await page.evaluate(() => navigator.clipboard.readText());
    expect(raw).toContain('"web_version"');
    expect(raw).not.toContain("tab-scoped-e2e-token");
  });
});
