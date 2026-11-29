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
  await expect(
    page.getByRole("heading", { name: "Durable coding transcript" }),
  ).toBeVisible();
  // The regression case for #197: the composer holds focus after a turn.
  await page.getByRole("textbox", { name: "Message Octos" }).click();
  await page.keyboard.press("Control+f");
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
