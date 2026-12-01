import { expect, test } from "@playwright/test";

import { connectAndStartWorkspace, FIXTURE_ORIGIN } from "./fixture-session";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });
// N92: long command output folds head+tail with the exact hidden count,
// expands, keeps safe ANSI, searches, copies raw text, shows the exit code.
const longOutput = (tail: string) =>
  Array.from({ length: 60 }, (_, i) => `build step ${i + 1}`).join("\n") + tail;

test("folds long command output, searches, copies and shows exit code (N92)", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, `/workspace/n92-${Date.now()}`);
  const composer = page.getByRole("textbox", { name: "Message Octos" });
  await composer.fill(
    `[command-output]\n${longOutput("")}\n\x1b[32m✓ done\x1b[0m`,
  );
  await composer.press("Enter");
  // Expand the steps group and the command card to reach its output.
  await page.getByText("Ran 1 step").click();
  await page.getByText(/Run command/).click();
  const card = page.locator("[data-command-output]");
  await card.waitFor({ state: "visible" });
  // Folded: head + tail + the exact hidden count; the middle stays hidden.
  await expect(
    card.getByRole("button", { name: /folded lines — expand all/ }),
  ).toHaveText(/37 folded lines/);
  await expect(card).toContainText("build step 12");
  await expect(card).not.toContainText("build step 13");
  await expect(card).toContainText("build step 60");
  // Exit badge from the tool event's own trailer; ANSI colour kept as a span.
  await expect(card.locator("[data-exit='0']")).toBeVisible();
  await expect(card.locator("[data-ansi='fg-green']")).toHaveText("✓ done");

  // Search navigates matches and expands to reveal a hidden one.
  await card.getByRole("searchbox", { name: "Search output" }).fill("step 30");
  await card.getByRole("button", { name: "Next match" }).click();
  await expect(card).toContainText("build step 30");
  await expect(card.getByText("1 of 1")).toBeVisible();

  // Copy carries the raw text only — no fold marker, no markup.
  await card.getByRole("button", { name: "Copy output" }).click();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toContain("build step 30");
  expect(clip).toContain("build step 60");
  expect(clip).not.toContain("folded");
});

test("failed command output opens at the real stderr section (N92)", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, `/workspace/n92f-${Date.now()}`);
  const composer = page.getByRole("textbox", { name: "Message Octos" });
  await composer.fill(
    `[command-output exit=1]\n${longOutput("\n--- stderr ---\nTypeError: boom")}`,
  );
  await composer.press("Enter");
  await page.getByText(/Run command/).click();
  const card = page.locator("[data-command-output]");
  await card.getByRole("button", { name: "Load saved output" }).click();
  // Exit badge shows 1; the stderr tail is visible without expanding; the
  // folded middle still reports its count.
  await expect(card.locator("[data-exit='1']")).toBeVisible();
  await expect(card).toContainText("TypeError: boom");
  await expect(card).not.toContainText("build step 60");
  await expect(
    card.getByRole("button", { name: /folded lines — expand all/ }),
  ).toBeVisible();
});

test.describe("zh", () => {
  test.use({ locale: "zh-CN", viewport: { width: 390, height: 844 } });
  test("390px zh fold and search labels (N92)", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("服务器地址").fill(FIXTURE_ORIGIN);
    await page
      .getByLabel("访问令牌", { exact: true })
      .fill("tab-scoped-e2e-token");
    await page.getByRole("button", { name: "连接", exact: true }).click();
    const path = page.getByLabel("服务器工作区路径");
    await path.fill(`/workspace/n92-zh-${Date.now()}`);
    await path.press("Enter");
    const composer = page.getByRole("textbox", { name: "给 Octos 发消息" });
    await composer.waitFor({ state: "visible" });
    await composer.fill(`[command-output]\n${longOutput("")}`);
    await composer.press("Enter");
    await page.getByText("执行了 1 步").click();
    await page.getByText(/运行命令/).click();
    const card = page.locator("[data-command-output]");
    await expect(
      card.getByRole("button", { name: /已折叠 36 行 — 展开全部/ }),
    ).toBeVisible();
    await expect(card.getByLabel("搜索输出")).toBeVisible();
    await expect(card.getByText("退出码 0")).toBeVisible();
    await card.getByRole("button", { name: /已折叠 36 行/ }).click();
    await expect(card).toContainText("build step 30");
    await expect(card.getByRole("button", { name: "折叠输出" })).toBeVisible();
  });
});
