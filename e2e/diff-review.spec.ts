import { expect, test, type Page } from "@playwright/test";
import {
  messageBox,
  sessionPanelToggle,
  startSession,
} from "./fixture-session";
import { interceptRequests } from "./wire";
// prettier-ignore
type PreviewLine = { kind: string; content: string; old_line?: number; new_line?: number };

async function openReview(page: Page, lines: PreviewLine[]) {
  await interceptRequests(page, undefined, (response, request) => {
    if (request?.method !== "diff/preview/get") return;
    response.result.preview.title = "Review precise code changes";
    response.result.preview.files = [
      {
        path: "src/settings.ts",
        status: "modified",
        hunks: [{ header: "@@ -1,3 +1,3 @@", lines }],
      },
    ];
  });
  await startSession(page, "/workspace/diff-review");
  const composer = messageBox(page);
  await composer.fill("Review syntax fixture");
  await composer.press("Enter");
  // prettier-ignore
  await expect(sessionPanelToggle(page)).toHaveAccessibleName("Session panel, 1 changed",);
  return openChanges(page);
}
/** Opens the session panel on its Changes tab: the diff sits beside the chat. */

async function openChanges(page: Page) {
  await sessionPanelToggle(page).click();
  await page.getByRole("tab", { name: /^Changes/ }).click();
  const changes = page.getByRole("tabpanel", { name: /^Changes/ });
  await expect(changes).toBeVisible();
  return changes;
}

// prettier-ignore
const replacement: PreviewLine[] = [
  { kind: "context", content: "// Preserve every character of the proposed edit", old_line: 1, new_line: 1 },
  { kind: "removed", content: '\tconst 名称 = "旧值😀"; return false;  ', old_line: 2 },
  { kind: "added", content: '\tconst 名称 = "新值🌏"; return true;  ', new_line: 2 },
  { kind: "context", content: 'const html = "<img src=x onerror=alert(1)>";', old_line: 3, new_line: 3 },
];

// prettier-ignore
test("diff syntax, selection and keyboard", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const dialog = await openReview(page, replacement);
  await expect(dialog.getByRole("button", { name: "Written: apps/web/src/app/App.tsx" })).toBeVisible();
  await expect(dialog.locator("summary").filter({ hasText: "src/settings.ts" })).toHaveAccessibleName("Edited: src/settings.ts");
  const codes = dialog.locator(".diff-line > code");
  await expect(dialog.locator(".shiki-color-keyword").first()).toBeVisible();
  expect(await codes.allTextContents()).toEqual(replacement.map((line) => line.content));
  expect(await dialog.locator("img, script").count()).toBe(0);
  const changedWords = async (row: string) =>
    (await dialog.locator(`${row} [class*="changedWord"]`).allTextContents()).join("");
  expect(await changedWords(".diff-removed")).toBe("旧值😀false");
  expect(await changedWords(".diff-added")).toBe("新值🌏true");
  await expect(messageBox(page)).toBeInViewport();
  const selected = await codes.nth(2).evaluate((element) => {
    const range = document.createRange(); range.selectNodeContents(element);
    const selection = window.getSelection()!;
    selection.removeAllRanges(); selection.addRange(range);
    return selection.toString();
  });
  expect(selected).toBe(replacement[2]!.content);
  const hunk = dialog.locator(".diff-hunk");
  await hunk.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
  expect(await hunk.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await hunk.press("Tab");
  const back = dialog.getByRole("button", { name: "Back to conversation" });
  await expect(back).toBeFocused(); await page.keyboard.press("Shift+Tab"); await expect(hunk).toBeFocused();
  await hunk.press("Tab"); await page.keyboard.press("Enter"); await expect(messageBox(page)).toBeFocused();
  await page.getByRole("button", { name: "Close session panel" }).click(); await expect(dialog).toBeHidden();
  await page.setViewportSize({ width: 320, height: 480 }); await sessionPanelToggle(page).click();
  const drawer = page.getByRole("dialog", { name: "Session panel" });
  await expect(drawer.getByRole("tab", { name: /^Changes/ })).toHaveAttribute("aria-selected", "true");
  const close = await drawer.getByRole("button", { name: "Close session panel" }).boundingBox();
  expect(close!.x + close!.width).toBeLessThanOrEqual(320);
  await page.keyboard.press("Escape"); await expect(drawer).toHaveCount(0);
  await expect(sessionPanelToggle(page)).toBeFocused(); expect(errors).toEqual([]);
});
