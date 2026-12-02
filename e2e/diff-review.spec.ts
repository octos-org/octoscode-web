import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  messageBox,
  sessionPanelToggle,
  startSession,
} from "./fixture-session";
import { advertiseOperations, interceptRequests, sendResult } from "./wire";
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
  await expect(sessionPanelToggle(page)).toHaveAccessibleName(
    "Session panel, 1 changed",
  );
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

// prettier-ignore
test("Changes ignores a late workspace reply after scope change", async ({ page }) => {
  let release: (() => void) | undefined;
  let reads = 0, openedProfile = "";
  await page.routeWebSocket("**/api/ui-protocol/ws**", (socket) => {
    const server = socket.connectToServer();
    const workspaceRequests = new Set<string>();
    socket.onMessage((message) => {
      const request = JSON.parse(String(message));
      if (request.method === "diff/workspace/get") {
        expect(Object.keys(request.params).sort()).toEqual(["profile_id", "session_id"]);
        expect(openedProfile).not.toBe(""); expect(request.params.profile_id).toBe(openedProfile);
        workspaceRequests.add(request.id); reads++;
      }
      server.send(message);
    });
    server.onMessage((message) => {
      const response = JSON.parse(String(message));
      if (response.result?.opened?.active_profile_id) openedProfile = response.result.opened.active_profile_id;
      if (workspaceRequests.has(response.id) && reads > 1) release = () => socket.send(message);
      else socket.send(message);
    });
  });
  await startSession(page, "/workspace/diff-review");
  const dialog = await openChanges(page);
  await expect(dialog.getByRole("heading", { name: "Workspace uncommitted changes" })).toBeVisible();
  await expect(dialog.locator(".diff-file").first()).toBeVisible();
  await expect(dialog.getByText("Includes staged, unstaged and untracked files. Changes may come from other sessions.")).toBeVisible();
  await dialog.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect.poll(() => Boolean(release)).toBe(true);
  await dialog.getByRole("button", { name: "This session", exact: true }).click();
  await expect(dialog.getByText("No session change preview yet. You can also inspect uncommitted Git changes.")).toBeVisible();
  release!(); await expect(dialog.locator(".diff-file")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "This session", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Close session panel" }).click(); await expect(dialog).toHaveCount(0);
});

// prettier-ignore
test("commit review keyboard focus", async ({ page }) => {
  const prepare = "session/turn_commit/prepare", apply = "session/turn_commit/apply";
  const applies: unknown[] = [];
  await interceptRequests(page, (request, socket) => {
    if (request.method === prepare) {
      sendResult(socket, request.id, {
        ...request.params, review_id: "r1", branch: "main", head: "a".repeat(40),
        files: [{ path: "minutes.md", patch: "@@ -1 +1 @@\n-Draft minutes\n+Reviewed minutes\n" }],
        suggested_message: "Update minutes",
      });
      return true;
    }
    if (request.method === apply) {
      applies.push(request.params);
      sendResult(socket, request.id, { ...request.params, branch: request.params.new_branch ?? "main", commit: "b".repeat(40) });
      return true;
    }
  }, (frame) => advertiseOperations(frame.result, [prepare, apply], ["session.turn_commit.v1"]));
  await startSession(page, "/workspace/commit-keyboard");
  const composer = messageBox(page);
  await composer.fill("Edit the meeting minutes"); await composer.press("Enter");
  const permission = page.getByRole("button", { name: /^Permission:/ }).first();
  for (const name of [/^Read only .*Network blocked/, /^Write .*Network blocked/]) {
    await permission.click();
    await page.getByRole("menuitemradio", { name }).click();
  }
  const dialog = await openChanges(page);
  const tabTo = async (locator: Locator) => {
    await page.keyboard.press("Tab"); await expect(locator).toBeFocused();
  };
  const review = dialog.getByRole("button", { name: "Review this turn for commit" });
  const file = dialog.locator("summary").filter({ hasText: "minutes.md" });
  const patch = dialog.locator("pre");
  const message = dialog.getByRole("textbox", { name: "Commit message" });
  const destination = dialog.getByRole("combobox", { name: "Commit to" });
  const confirm = dialog.getByRole("button", { name: "Confirm local commit" });
  await review.focus(); await page.keyboard.press("Enter"); await expect(file).toBeFocused();
  await file.press("Enter"); await expect(patch).toBeHidden(); await file.press("Enter");
  await tabTo(patch); await expect(patch).toContainText("-Draft minutes\n+Reviewed minutes");
  await expect(patch).toHaveAttribute("title", "Patch for minutes.md");
  await tabTo(message); await message.press("ControlOrMeta+A"); await message.pressSequentially("Record meeting decisions");
  await tabTo(destination); await expect(destination).toHaveValue("current");
  await destination.press("End"); await expect(destination).toHaveValue("new");
  await tabTo(dialog.getByLabel("New branch name")); await page.keyboard.type("notes-review");
  await page.keyboard.press("Escape"); await expect(message).toHaveCount(0); await expect(review).toBeFocused();
  expect(applies).toHaveLength(0);
  await page.keyboard.press("Enter"); await expect(file).toBeFocused();
  await tabTo(patch); await tabTo(message); await tabTo(destination); await tabTo(confirm);
  await page.keyboard.press("Enter");
  const receipt = dialog.getByRole("status");
  await expect(receipt).toContainText("Committed bbbbbbbbbbbb on main."); await expect(receipt).toBeFocused();
  expect(applies).toHaveLength(1);
});
