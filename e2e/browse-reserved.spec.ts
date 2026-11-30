import { expect, test } from "@playwright/test";

import { FIXTURE_ORIGIN } from "./fixture-session";

/**
 * T-0875 (N73): browsing to a folder Core reserves for Chat workspaces whose
 * path does NOT look like /home|Users/<name> must show the typed refusal in
 * the browse view — before this fix the refusal vanished there. The typed
 * path stays editable and choosing another folder must still work; the
 * reserved boundary itself is unchanged.
 */
const BROWSE_TOKEN = "workspace-browse-e2e-token";
const RESERVED = "protected Chat workspace";

async function connectBrowse(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByLabel("Server origin").fill(FIXTURE_ORIGIN);
  await page.getByLabel("Access token", { exact: true }).fill(BROWSE_TOKEN);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  const form = page.getByRole("region", {
    name: /Add workspace|Browse server folders/,
  });
  await expect(form).toBeVisible();
}

async function openTmpFolder(page: import("@playwright/test").Page) {
  const browser = page.getByRole("region", { name: "Browse server folders" });
  if (!(await browser.isVisible().catch(() => false))) {
    await page.getByRole("button", { name: "Browse server folders" }).click();
  }
  // Up to the root, then into /tmp.
  for (const _step of [0, 1]) {
    await page.getByRole("button", { name: "Go to the parent folder" }).click();
  }
  await page.getByRole("button", { name: "Open folder tmp" }).click();
}

test("browse shows the reserved refusal, keeps the path, and recovers (N73)", async ({
  page,
}) => {
  await connectBrowse(page);
  await openTmpFolder(page);
  await page.getByRole("button", { name: "Open folder t0875-home" }).click();
  await page
    .getByRole("button", { name: "Use this folder", exact: true })
    .click();

  // The typed refusal appears in the browse view instead of vanishing.
  const refusal = page.getByRole("alert");
  await expect(refusal).toContainText(RESERVED);
  // The browser stays usable — the refusal is not an empty session and the
  // client did not auto-swap folders. Siblings sit one level up.
  await page.getByRole("button", { name: "Go to the parent folder" }).click();
  await expect(
    page.getByRole("button", { name: "Open folder t0875-safe" }),
  ).toBeVisible();

  // The typed path is preserved for the manual form.
  await page.getByRole("button", { name: "Enter path manually" }).click();
  const form = page.getByRole("region", { name: /Add workspace/ });
  await expect(form.getByLabel("Server workspace path")).toHaveValue(
    "/tmp/t0875-home",
  );
  await page.getByRole("button", { name: "Browse server folders" }).click();
  // Browsing reopens at the refused path; its parent is /tmp itself.
  await page.getByRole("button", { name: "Go to the parent folder" }).click();

  // A plain (non-reserved) refusal is shown the same way.
  await page.getByRole("button", { name: "Open folder t0875-broken" }).click();
  await page
    .getByRole("button", { name: "Use this folder", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "workspace validation failed",
  );

  // Recovery: a normal folder opens the coding session.
  await page.getByRole("button", { name: "Go to the parent folder" }).click();
  await page.getByRole("button", { name: "Open folder t0875-safe" }).click();
  await page
    .getByRole("button", { name: "Use this folder", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Message Octos" }),
  ).toBeEnabled();
});

test.describe("zh", () => {
  test.use({ locale: "zh-CN", viewport: { width: 390, height: 844 } });
  test("390px zh browse shows the localized reserved reason (N73)", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByLabel("服务器地址").fill(FIXTURE_ORIGIN);
    await page.getByLabel("访问令牌", { exact: true }).fill(BROWSE_TOKEN);
    await page.getByRole("button", { name: "连接", exact: true }).click();
    const browser = page.getByRole("region", { name: "浏览服务器文件夹" });
    await expect(browser).toBeVisible();
    for (const _step of [0, 1]) {
      await page.getByRole("button", { name: "转到上一级文件夹" }).click();
    }
    await page.getByRole("button", { name: "打开文件夹 tmp" }).click();
    await page.getByRole("button", { name: "打开文件夹 t0875-home" }).click();
    await page
      .getByRole("button", { name: "使用此文件夹", exact: true })
      .click();
    const refusal = page.getByRole("alert");
    await expect(refusal).toContainText("受保护的 Chat 工作区");
    await expect(
      page.getByRole("button", { name: "手动输入路径" }),
    ).toBeVisible();
  });
});
