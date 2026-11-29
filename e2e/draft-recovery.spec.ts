import { expect, test } from "@playwright/test";
import { startSession } from "./fixture-session";
import { observeSent } from "./turn-observers";
import { stopButton } from "./sessions";

test("reload restores exact unsent text without dispatching it, and sent drafts stay cleared", async ({
  page,
}) => {
  const starts = observeSent(page, "turn/start");
  await startSession(page, "/workspace/draft-recovery");
  const input = page.getByRole("textbox", { name: "Message Octos" });
  const text = "  尚未发送的审阅说明 👩🏽‍💻\n\n保留最后的空白  ";
  await input.fill(text);
  await expect
    .poll(() => page.evaluate(() => JSON.stringify(localStorage)))
    .toContain("尚未发送");
  await page.reload();
  await expect(input).toHaveValue(text);
  expect(starts()).toHaveLength(0);
  await input.press("Enter");
  await expect.poll(() => starts().length).toBe(1);
  await expect(input).toHaveValue("");
  await expect(stopButton(page)).toBeHidden();
  await page.reload();
  await expect(input).toHaveValue("");
  expect(starts()).toHaveLength(1);
});

test("a Ctrl+K palette command keeps an unsent plain-text draft; a typed command still consumes its own", async ({
  page,
}) => {
  const forks = observeSent(page, "session/fork");
  const rollbacks = observeSent(page, "session/rollback");
  const branches = page.getByRole("dialog", { name: "Session branches" });
  await startSession(page, "/workspace/draft-command-guard");
  const input = page.getByRole("textbox", { name: "Message Octos" });
  const text = "DRAFT_PARENT_KEEP 未发送的审阅意见";
  await input.fill(text);
  const palette = page.getByRole("listbox", { name: "Commands" });

  const forkDialog = page.getByRole("dialog", { name: "Fork conversation" });
  const rewindDialog = page.getByRole("dialog", {
    name: "Rewind conversation",
  });
  async function choose(command: RegExp) {
    await page.keyboard.press("Control+k");
    await palette.getByRole("option", { name: command }).click();
  }
  for (const [command, dialog] of [
    [/^\/fork\b/, forkDialog],
    [/^\/rewind\b/, rewindDialog],
  ] as const) {
    await choose(command);
    await expect(dialog).toBeVisible();
    await expect(page.locator(".composer textarea")).toHaveValue(text);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(input).toHaveValue(text);
  }
  expect(forks()).toHaveLength(0);
  await choose(/^\/fork\b/);
  await forkDialog.getByLabel("New conversation name").fill("draft-guard");
  await forkDialog
    .getByRole("button", { name: "Create conversation fork" })
    .click();
  await expect.poll(() => forks().length).toBe(1);
  await forkDialog.getByRole("button", { name: "Close history" }).click();
  const branchMenu = page.getByRole("button", {
    name: "Branches",
    exact: true,
  });
  await branchMenu.click();
  await branches.getByRole("button", { name: /draft-guard/ }).click();
  await expect(input).toHaveValue("");
  await branchMenu.click();
  await branches
    .getByRole("listitem")
    .getByRole("button", { disabled: false })
    .click();
  await expect(input).toHaveValue(text);

  await input.fill("/rewind");
  await input.press("Enter");
  await expect(rewindDialog).toBeVisible();
  await expect(page.locator(".composer textarea")).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(rewindDialog).toBeHidden();
  expect(rollbacks()).toHaveLength(0);
});
