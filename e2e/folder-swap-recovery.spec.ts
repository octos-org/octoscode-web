import { BROWSE_TOKEN, folderPicker } from "./workspace-picker";
import { connectZh } from "./fixture-session";
import { expect, test, type Page, type Locator } from "@playwright/test";

/**
 * T-0740 (T-0739 R1/R2/R3): a user home root is refused with the typed
 * `-32120 chat_workspace_reserved`. Both refusal surfaces — the picker's
 * typed-path form and the first-run wizard — must show the Chinese reason and
 * an explicit folder-swap entry, and the recovery must reach a subfolder and
 * open a coding session. The new-folder input carries an accessible name.
 */
test.use({ locale: "zh-CN" });

async function enterHomePath(page: Page, path: string) {
  await page.getByRole("button", { name: "手动输入路径" }).click();
  const form = page.getByRole("region", { name: "添加工作区" });
  await form.getByLabel("服务器工作区路径").fill(path);
  await form.getByRole("button", { name: "开始会话" }).click();
  return form;
}

async function folderSwapButton(failure: Locator) {
  await expect(failure).toContainText("受保护的 Chat 工作区");
  const swap = failure.getByRole("button", { name: "更换文件夹", exact: true });
  await expect(swap).toBeVisible();
  return swap;
}

test("reserved home folder: disabled main button, typed refusal, folder swap", async ({
  page,
}) => {
  await connectZh(page, BROWSE_TOKEN);

  const picker = folderPicker(page, "zh");
  // The home root itself is never directly usable: the main action is
  // disabled with the hint, and the new-folder name input is labelled.
  await picker.up(2);
  await picker.folder("home").click();
  await picker.folder("t0740-user").click();
  await expect(picker.use).toBeDisabled();
  await expect(
    page.getByText("主目录不能直接用作工作区", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "新建文件夹", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "新文件夹名称" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "取消", exact: true }).click();

  // Typed manually, the refusal is Chinese and offers the folder swap.
  const form = await enterHomePath(page, "/home/t0740-user");
  const swap = await folderSwapButton(form.getByRole("alert"));
  await swap.click();
  await expect(
    page.getByText("主目录不能直接用作工作区", { exact: false }),
  ).toBeVisible();

  // A subfolder is the recovery: the coding session actually opens.
  await picker.folder("project").click();
  await picker.use.click();
  await expect(
    page.getByPlaceholder("让 Octos 修改、解释或审查代码…"),
  ).toBeEnabled();
});

test("wizard refusal is translated and offers folder swap to the browser", async ({
  page,
}) => {
  await connectZh(page, BROWSE_TOKEN);
  await enterHomePath(page, "/home/t0740-fresh");
  const onboarding = page.getByRole("dialog", {
    name: "设置你的编程助手",
  });
  await expect(onboarding).toBeVisible();
  await onboarding.getByRole("button", { name: "继续", exact: true }).click();
  await onboarding
    .getByLabel("使用自定义 OpenAI 兼容地址", { exact: true })
    .check();
  await onboarding
    .getByLabel("自定义 OpenAI 兼容基础地址", { exact: true })
    .fill("http://127.0.0.1:11434/v1");
  await onboarding
    .getByRole("button", { name: "测试、保存并打开", exact: true })
    .click();

  // The typed refusal inside the wizard is Chinese (T-0739 R2), not the
  // English constant, and carries the same folder-swap recovery.
  const failure = onboarding.getByRole("alert").last();
  const swap = await folderSwapButton(failure);
  await expect(failure).not.toContainText("protected Chat workspace");
  await swap.click();

  // Folder swap leaves the wizard and opens the folder browser.
  await expect(onboarding).toBeHidden();
  await expect(
    page.getByRole("button", { name: "转到上一级文件夹" }),
  ).toBeVisible();
});
