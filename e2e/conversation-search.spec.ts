import { expect, test } from "@playwright/test";
import { connectAndStartWorkspace } from "./fixture-session";

import {
  expectCurrentRow,
  productNavigation,
  selectedSessionId,
  sendPrompt,
  sessionRow,
} from "./sessions";

test("⌘F opens the search bar over an open session and matches transcript text", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, "/workspace/cross-browser");
  await sendPrompt(page, "Show the Markdown transcript surface");
  await page.getByText("Durable coding transcript", { exact: true }).waitFor();
  // The regression case for #197: the composer holds focus after a turn.
  await page.getByRole("textbox", { name: "Message Octos" }).press("Control+f");
  const search = page.getByPlaceholder("Search conversation");
  const count = page.locator("[role='search'] [class*='count']");
  await search.fill("the");
  await expect(count).toHaveText(/^1\/(?:[2-9]|\d{2,})$/);
  await search.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(count).toHaveText(/^1\//);
  await search.press("Enter");
  await expect(count).toHaveText(/^2\//);
  await search.fill("no-such-transcript-text");
  await page.getByRole("search").getByText("Clear search").click();
  await expect(search).toHaveValue("");
});

test("opens an imported search result without changing the active Octos session", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, "/workspace/archive-search");
  const sidebar = productNavigation(page);
  const active = sessionRow(sidebar, await selectedSessionId(sidebar));
  await sidebar.getByRole("button", { name: "Search sessions" }).click();
  await sidebar
    .getByLabel("ChatGPT export file")
    .setInputFiles("e2e/fixtures/chatgpt/conversations.json");
  const search = sidebar.getByRole("textbox", { name: "Search sessions" });
  await search.fill("cerulean");
  await sidebar.getByRole("button", { name: "Old project notes" }).click();
  const reader = page.getByRole("dialog");
  await expect(reader).toContainText("Kept final response");
  await expect(reader).not.toContainText("Discarded draft");
  await reader.getByRole("button", { name: "Close" }).click();
  await search.press("Escape");
  await expectCurrentRow(active);
});

test("Code session: search covers replies and opens folded tool output (N93)", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, "/workspace/n93-search");
  await sendPrompt(page, "Show the Markdown transcript surface");
  await page.getByText("Durable coding transcript", { exact: true }).waitFor();
  const composer = page.getByRole("textbox", { name: "Message Octos" });
  // A command tool whose output folds away behind the steps group and card.
  await composer.fill(
    "[command-output]\nprelude\nneedle deep inside the folded output\npostlude",
  );
  await composer.press("Enter");
  await page.getByText("Ran 1 step").waitFor();

  // Ctrl+F in a Code session: the bar opens without switching to Chat.
  await composer.press("Control+f");
  const search = page.getByPlaceholder("Search conversation");
  await expect(search).toBeVisible();
  await expect(composer).toBeVisible();

  // Reply text matches; the folded tool step opens for its own match.
  await search.fill("needle deep inside");
  // Wait for the group expansion + re-search to surface the tool output hit.
  const count = page.locator("[role='search'] [class*='count']");
  await expect(count).toHaveText(/\/2/);
  await page
    .getByRole("search")
    .getByRole("button", { name: "Next match" })
    .click();
  await expect(page.getByText("Run command fixture")).toBeVisible();
  await expect(
    page.getByText("needle deep inside the folded output", { exact: true }),
  ).toBeVisible();

  // First Escape clears the query, the second closes the bar; the
  // transcript keeps its text.
  await search.press("Escape");
  await search.press("Escape");
  await expect(page.getByPlaceholder("Search conversation")).toHaveCount(0);
  await expect(
    page.getByText("Durable coding transcript", { exact: true }),
  ).toBeVisible();
});

test.describe("zh", () => {
  test.use({ locale: "zh-CN", viewport: { width: 390, height: 844 } });
  test("390px zh search bar over a code session (N93)", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("服务器地址").fill("http://127.0.0.1:50080");
    await page
      .getByLabel("访问令牌", { exact: true })
      .fill("tab-scoped-e2e-token");
    await page.getByRole("button", { name: "连接", exact: true }).click();
    const path = page.getByLabel("服务器工作区路径");
    await path.fill(`/workspace/n93-zh-${Date.now()}`);
    await path.press("Enter");
    const composer = page.getByRole("textbox", { name: "给 Octos 发消息" });
    await composer.waitFor({ state: "visible" });
    await composer.press("Control+f");
    const search = page.getByPlaceholder("搜索对话");
    await expect(search).toBeVisible();
    await search.fill("没有这样的话");
    await expect(page.getByRole("search").getByText("没有匹配")).toBeVisible();
    // First Escape clears the query, the second closes the bar.
    await search.press("Escape");
    await expect(search).toHaveValue("");
    await search.press("Escape");
    await expect(page.getByPlaceholder("搜索对话")).toHaveCount(0);
  });
});
