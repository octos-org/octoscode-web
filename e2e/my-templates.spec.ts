import { expect, test } from "@playwright/test";

import { connectAndStartWorkspace } from "./fixture-session";

// N78: save a turn as an editable My template, reuse, rename, delete.
const PROMPT = "Say exactly OK";

test("saves a turn as a template, reuses, renames and deletes it (N78)", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, "/srv/work/my-templates");
  const composer = page.getByRole("textbox", { name: "Message Octos" });
  await composer.fill(PROMPT);
  await composer.press("Enter");
  await page.getByRole("button", { name: "Save as my template" }).click();
  const dialog = page.getByRole("dialog", { name: "Save as my template" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: "Prompt" })).toHaveValue(
    PROMPT,
  );
  await expect(dialog.getByRole("radio", { name: "Read only" })).toBeChecked();
  await expect(
    dialog.getByRole("radio", { name: "Edits files" }),
  ).toBeVisible();
  await dialog.getByRole("textbox", { name: "Name" }).fill("Weekly notes");
  await dialog
    .getByRole("textbox", { name: "What to prepare (optional)" })
    .fill("Bring the week's data.");
  await dialog.getByRole("button", { name: "Save template" }).click();

  await page.getByRole("button", { name: "New session", exact: true }).click();
  await page
    .getByRole("button", { name: /^my-templates$/ })
    .first()
    .click();
  await page.getByRole("textbox", { name: "Message Octos" }).waitFor();
  const mine = page.locator('[data-my-templates="true"]');
  const row = (text: string) =>
    page.locator("[data-my-template]").filter({ hasText: text });
  await expect(
    row("Weekly notes").getByText("Bring the week's data."),
  ).toBeVisible();
  await row("Weekly notes")
    .getByRole("button", { name: "Use template" })
    .click();
  await expect(composer).toHaveValue(PROMPT);
  await expect(page.getByRole("article")).toHaveCount(0);

  await row("Weekly notes").getByRole("button", { name: "Rename" }).click();
  const rename = page.getByRole("textbox", { name: "New name" });
  await rename.fill("Weekly recap");
  await rename.press("Enter");
  await page.reload();
  await expect(mine.getByText("Weekly recap")).toBeVisible();

  await row("Weekly recap").getByRole("button", { name: "Delete" }).click();
  await row("Weekly recap")
    .getByRole("button", { name: "Confirm delete" })
    .click();
  await expect(mine).toBeHidden();
});

test.describe("zh", () => {
  test.use({ locale: "zh-CN", viewport: { width: 390, height: 844 } });
  test("390px zh dialog labels and keyboard save (N78)", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("服务器地址").fill("http://127.0.0.1:50080");
    await page
      .getByLabel("访问令牌", { exact: true })
      .fill("tab-scoped-e2e-token");
    await page.getByRole("button", { name: "连接", exact: true }).click();
    const path = page.getByLabel("服务器工作区路径");
    await path.fill(`/workspace/t0882-zh-${Date.now()}`);
    await path.press("Enter");
    const composer = page.getByRole("textbox", { name: "给 Octos 发消息" });
    await composer.waitFor({ state: "visible" });
    await composer.fill("Say exactly OK");
    await composer.press("Enter");
    await page.getByRole("button", { name: "存为我的模板" }).click();
    const dialog = page.getByRole("dialog", { name: "存为我的模板" });
    await expect(dialog.getByText(/名称|提示词/).first()).toBeVisible();
    const save = dialog.getByRole("button", { name: "保存模板" });
    while (!(await save.evaluate((el) => document.activeElement === el))) {
      await page.keyboard.press("Tab");
    }
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
  });
});

test("my templates stay inside their workspace and restore on switch (N78)", async ({
  page,
}) => {
  // Workspace A: save a template from a real turn.
  await connectAndStartWorkspace(page, "/srv/work/my-templates-a");
  const composer = page.getByRole("textbox", { name: "Message Octos" });
  await composer.fill(PROMPT);
  await composer.press("Enter");
  await page.getByRole("button", { name: "Save as my template" }).click();
  const dialog = page.getByRole("dialog", { name: "Save as my template" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("Weekly notes");
  await dialog.getByRole("button", { name: "Save template" }).click();

  // Workspace B: the same user's shelf does not show up there.
  await page.getByRole("button", { name: "New session", exact: true }).click();
  await page.getByRole("button", { name: "Add workspace" }).first().click();
  await page
    .getByLabel("Server workspace path")
    .fill("/srv/work/my-templates-b");
  await page
    .getByRole("button", { name: /^(Add & Start|Start session)$/ })
    .click();
  await page.getByRole("textbox", { name: "Message Octos" }).waitFor();
  await expect(page.locator('[data-my-templates="true"]')).toHaveCount(0);

  // Switching back to workspace A's blank session restores its shelf —
  // the empty home shows workspace A's own rows again.
  await page
    .locator('[role="treeitem"][data-session-id*="/srv/work/my-templates-a"]', {
      hasText: "New session",
    })
    .click();
  await expect(
    page.locator("[data-my-template]").filter({ hasText: "Weekly notes" }),
  ).toBeVisible();
});
