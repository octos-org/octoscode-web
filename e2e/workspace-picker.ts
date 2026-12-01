import { expect, type Page } from "@playwright/test";
import { submitConnection } from "./fixture-session";

// Only this fixture token advertises the server folder browser.
export const BROWSE_TOKEN = "workspace-browse-e2e-token";

export async function connectWorkspacePicker(page: Page, token = BROWSE_TOKEN) {
  await page.goto("/");
  await expect(page.locator("#connection-title")).toBeVisible();
  await submitConnection(page, token);
  const form = page.getByRole("region", {
    name: /Add workspace|Browse server folders/,
  });
  await expect(form).toBeVisible();
  return form;
}

export function folderPicker(page: Page, language: "en" | "zh" = "en") {
  const zh = language === "zh";
  const browseName = zh ? "浏览服务器文件夹" : "Browse server folders";
  const parent = page.getByRole("button", {
    name: zh ? "转到上一级文件夹" : "Go to the parent folder",
  });
  return {
    surface: page.getByRole("region", { name: browseName }),
    browse: page.getByRole("button", { name: browseName }),
    path: page.locator('[data-browse-path="true"]'),
    parent,
    use: page.getByRole("button", {
      name: zh ? "使用此文件夹" : "Use this folder",
      exact: true,
    }),
    folder: (name: string) =>
      page.getByRole("button", {
        name: `${zh ? "打开文件夹" : "Open folder"} ${name}`,
      }),
    async up(levels: number) {
      for (let i = 0; i < levels; i++) await parent.click();
    },
  };
}

/** English fixtures can initially show either the form or its folder browser. */
export async function openFolderPicker(page: Page) {
  const form = await connectWorkspacePicker(page);
  const picker = folderPicker(page);
  if (!(await picker.surface.isVisible()))
    await form.getByRole("button", { name: "Browse server folders" }).click();
  await expect(picker.surface).toBeVisible();
  return picker;
}

/** Add another workspace from an open session. */
export async function addWorkspace(page: Page, path: string) {
  await page.getByRole("button", { name: "Add workspace" }).click();
  const dialog = page.getByRole("dialog", { name: "Add workspace" });
  await dialog.getByLabel("Server workspace path").fill(path);
  await dialog
    .getByRole("button", { name: /^(Add & Start|Start session)$/ })
    .click();
  await expect(page.getByText(path, { exact: true })).toBeVisible();
}
