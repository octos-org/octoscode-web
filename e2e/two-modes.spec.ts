import { expect, test, type Page } from "@playwright/test";
import { submitWithEnter } from "./fixture-session";
import { holdPermissionReceipt } from "./permission-receipt";
import { stopButton } from "./sessions";
import {
  composer,
  newChat,
  turnFlagOn,
  allowFileOutputs,
  revokeFileOutputs,
} from "./two-modes";

const unconfirmedPermission =
  "The server hasn't confirmed this chat's permission change.";
const permissionNotice = (page: Page, text: string) =>
  page
    .getByRole("region", { name: "File outputs", exact: true })
    .getByRole("paragraph")
    .filter({ hasText: text });

// T-0668 (T-0622 F-01): a reload in Chat forgot Code's Session, so switching
// back landed on the Code home although the server still listed it.

// T-0666 (audit T-0623 P1): Core can already write once it applied Allow, so
// the page starts nothing until the receipt is verified and read back.
test("nothing starts while a chat's permission change is unconfirmed, from Enter or Send", async ({
  page,
}) => {
  await turnFlagOn(page);
  const receipt = await holdPermissionReceipt(page);
  await newChat(page);
  const allow = allowFileOutputs(page);
  const revoke = revokeFileOutputs(page);
  const tryToSend = async (text: string) => {
    await submitWithEnter(composer(page), text);
    await expect(composer(page)).toHaveValue(text);
    await page.getByRole("button", { name: "Send prompt" }).click();
    await expect(composer(page)).toHaveValue(text);
  };

  await receipt.holdNext(() => allow.click());
  await tryToSend("Chat draft fixture as a file");
  // prettier-ignore
  await expect(page.getByText("Changing the permission. Sending waits until the server confirms it.",),).toBeVisible();
  receipt.release();
  await expect(revoke).toBeEnabled();
  expect(receipt.starts()).toBe(0);
  await composer(page).press("Enter");
  await expect(page.locator(".entry-user")).toHaveCount(1);
  await expect(stopButton(page)).toHaveCount(0);

  // A revoke the server does not confirm stays closed, is never sent again,
  // and only a re-read of the server's own value opens the chat.
  await receipt.holdNext(() => revoke.click());
  await tryToSend("Still allowed to write?");
  receipt.release((result) => {
    result.applied = false;
  });
  await expect(permissionNotice(page, unconfirmedPermission)).toBeVisible();
  await expect(allow.or(revoke)).toHaveCount(0);
  await tryToSend("Still allowed to write?");
  expect(receipt.starts()).toBe(1);
  await page
    .getByRole("button", { name: "Re-read the server's permission" })
    .click();
  await expect(allow).toBeVisible();
  await composer(page).press("Enter");
  await expect.poll(receipt.starts).toBe(2);
  expect(receipt.updates).toEqual([
    { mode: "workspace_write", network: "deny" },
    { mode: "read_only", network: "deny" },
  ]);
});
