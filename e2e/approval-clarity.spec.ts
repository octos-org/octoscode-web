import { interceptRequests } from "./wire";
import { expect, test, type Page } from "@playwright/test";
import {
  submitWithEnter,
  messageBox,
  connectAndStartWorkspace,
} from "./fixture-session";
import { observeFrames } from "./turn-observers";
import {
  holdPermissionReceipt,
  type PermissionSetResult,
} from "./permission-receipt";

const retryName = "Switch to write and continue";

async function prepareReadOnly(page: Page) {
  await connectAndStartWorkspace(
    page,
    `/workspace/approval-clarity-${Date.now()}`,
  );
  await page
    .getByRole("button", { name: /Session settings|Workspace write/ })
    .first()
    .click();
  const settings = page.getByRole("dialog", { name: "Session settings" });
  await settings
    .locator('button[aria-haspopup="menu"]')
    .filter({ hasText: /Write|Read/ })
    .first()
    .click();
  await page
    .getByRole("menuitemradio", { name: /^Read only · Network blocked/ })
    .click();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(settings).toHaveCount(0);
  await page.reload();
  const composer = messageBox(page);
  await expect(composer).toBeEnabled();
  return composer;
}

test("switching stops the running workaround, then redoes the request with write access", async ({
  page,
}) => {
  const frames = observeFrames(page);
  const watched = ["permission/profile/set", "turn/interrupt", "turn/start"];
  const composer = await prepareReadOnly(page);
  await submitWithEnter(composer, "Fail a write and ask to work around it");
  // The approval card covers the dock, so the way out has to live inside it.
  const approval = page.getByRole("dialog", { name: "Run product checks?" });
  const retry = approval.getByRole("button", { name: retryName });
  await expect(retry).toBeVisible();
  await expect(approval.getByRole("status")).toContainText(
    "This stops the current response",
  );
  const before = frames.sent.length;
  await retry.click();
  await expect(approval).toBeHidden();
  await page.getByText("Ran 1 step", { exact: true }).click();
  await page.locator("summary", { hasText: "Write file report.md" }).click();
  await expect(
    page.getByText("report.md written", { exact: true }),
  ).toBeVisible();
  expect(
    frames.sent
      .slice(before)
      .flatMap(({ method }) =>
        method && watched.includes(method) ? method : [],
      ),
  ).toEqual(watched);
});

// Core words a shell approval's body "Run command: <command>" and also sends
// the command, which the card shows on its own: it is read once (T-0857).
test("a standard command approval reads its command once", async ({ page }) => {
  await interceptRequests(page, undefined, (frame) => {
    if (frame.method === "approval/requested")
      frame.params.body = "Run command: pnpm check";
  });
  await connectAndStartWorkspace(page, `/workspace/command-once-${Date.now()}`);
  await submitWithEnter(messageBox(page), "Request approval fixture");
  const card = page.getByRole("dialog", { name: "Run product checks?" });
  const title = card.getByRole("heading", { name: "Run product checks?" });
  await card.press("Alt+a");
  await expect(title).toBeFocused();
  await expect(title).toHaveAccessibleDescription(
    /^Medium risk Impact: .+ Run command: pnpm check$/,
  );
  await title.press("Shift+Tab");
  await expect(card.getByRole("button").last()).toBeFocused();
});

// A permission retry redoes the request only on an applied workspace-write
// receipt for the network the user chose; any other answer is reported and
// starts nothing (T-0530).
for (const [answer, edit] of [
  [
    "broadens network access",
    (result) => {
      result.current!.network = "allow";
    },
  ],
  [
    "is not applied",
    (result) => {
      result.applied = false;
    },
  ],
] satisfies [string, (result: PermissionSetResult) => void][]) {
  test(`permission retry refuses a response that ${answer}`, async ({
    page,
  }) => {
    const receipt = await holdPermissionReceipt(page);
    const composer = await prepareReadOnly(page);
    await submitWithEnter(composer, "Fail a write fixture");
    const retry = page.getByRole("button", { name: retryName });
    await receipt.holdNext(() => retry.click());
    const before = receipt.starts();
    receipt.release(edit);
    await expect(
      page.getByText("The server did not apply workspace write permission."),
    ).toBeVisible();
    expect(receipt.starts()).toBe(before);
  });
}
