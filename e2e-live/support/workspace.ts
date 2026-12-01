import { expect, type Page } from "@playwright/test";
import { connect } from "../../e2e/fixture-session";

export function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for the live browser gate`);
  return value;
}

export const endpoint = `http://127.0.0.1:${process.env.OCTOSCODE_LIVE_WEB_PORT ?? "4174"}`;
export const token = required("OCTOSCODE_LIVE_TOKEN");
export const cwd = required("OCTOSCODE_LIVE_WORKSPACE");

export const navigation = (page: Page) =>
  page.getByRole("complementary", { name: "Product navigation" });
export const timeline = (page: Page) =>
  page.getByRole("log", { name: "Conversation timeline" });

export async function openWorkspace(page: Page) {
  await connect(page, "/", token, endpoint);
  const sidebar = navigation(page);
  await expect(sidebar).toBeVisible({ timeout: 30_000 });
  const add = page.getByRole("region", { name: "Add workspace" });
  const manual = page.getByRole("button", { name: "Enter path manually" });
  await expect(add.or(manual).first()).toBeVisible({ timeout: 30_000 });
  if (await manual.isVisible()) await manual.click();
  await expect(add).toBeVisible();
  await add.getByLabel("Server workspace path").fill(cwd);
  await add.getByRole("button", { name: "Start session" }).click();
  return sidebar;
}
