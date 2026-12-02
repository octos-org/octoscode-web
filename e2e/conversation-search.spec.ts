import { expect, test } from "@playwright/test";
import {
  messageBox,
  connectAndStartWorkspace,
  startChineseWorkspace,
  submitWithEnter,
} from "./fixture-session";

import {
  expectCurrentRow,
  productNavigation,
  selectedSessionId,
  sendPrompt,
  sessionRow,
} from "./sessions";

test("Ctrl+F searches transcript text and reveals matching folded tool output", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, "/workspace/cross-browser");
  await sendPrompt(page, "Show the Markdown transcript surface");
  const transcript = page.getByText("Durable coding transcript", {
    exact: true,
  });
  await expect(transcript).toBeVisible();
  const composer = messageBox(page);
  await submitWithEnter(
    composer,
    "[command-output]\nprelude\nneedle deep inside the folded output\npostlude",
  );
  await page.getByText("Ran 1 step").waitFor();
  // The regression case for #197: the composer holds focus after a turn.
  await composer.press("Control+f");
  await expect(composer).toBeVisible();
  const bar = page.getByRole("search");
  const search = bar.getByPlaceholder("Search conversation");
  const count = page.locator("[role='search'] [class*='count']");
  await search.fill("the");
  await expect(count).toHaveText(/^1\/(?:[2-9]|\d{2,})$/);
  await search.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(count).toHaveText(/^1\//);
  await search.press("Enter");
  await expect(count).toHaveText(/^2\//);
  await search.fill("no-such-transcript-text");
  await bar.getByText("Clear search").click();
  await expect(search).toHaveValue("");

  await search.fill("needle deep inside");
  // Wait for the group expansion + re-search to surface the tool output hit.
  await expect(count).toHaveText(/\/2/);
  await bar.getByRole("button", { name: "Next match" }).click();
  await expect(page.getByText("Run command fixture")).toBeVisible();
  await expect(
    page.getByText("needle deep inside the folded output", { exact: true }),
  ).toBeVisible();

  // Closing search keeps the original transcript visible.
  await search.press("Escape");
  await search.press("Escape");
  await expect(search).toHaveCount(0);
  await expect(transcript).toBeVisible();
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

test.describe("zh", () => {
  test.use({ locale: "zh-CN", viewport: { width: 390, height: 844 } });
  test("390px zh search bar over a code session (N93)", async ({ page }) => {
    const composer = await startChineseWorkspace(
      page,
      `/workspace/n93-zh-${Date.now()}`,
    );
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
