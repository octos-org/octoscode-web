import { postFixture } from "./fixture-controls";
import { expect, test } from "@playwright/test";
import { connectAndStartWorkspace, runFolder } from "./fixture-session.ts";
import {
  composer,
  newSessionIn,
  productNavigation,
  sendPrompt,
} from "./sessions.ts";
import { observeSent } from "./turn-observers.ts";

// N77: picked sessions are archived in this browser and come back from the
// archive; a batch delete confirms once and deletes one session at a time.
test("picked sessions are archived, restored from the archive, and deleted one by one", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  const folder = runFolder("session-bulk");
  await postFixture(
    request,
    `session-list/scoped?workspace=${encodeURIComponent(folder)}`,
  );
  const deletes = observeSent(page, "session/delete");
  await connectAndStartWorkspace(page, folder);
  const navigation = productNavigation(page);
  for (const prompt of ["Bulk one", "Bulk two", "Bulk three"]) {
    if (prompt !== "Bulk one")
      await newSessionIn(navigation, folder.split("/").pop()!);
    await sendPrompt(page, prompt);
    await expect(composer(page)).toBeEnabled({ timeout: 30_000 });
  }
  const sessions = navigation.locator('[role="treeitem"][data-session-id]');
  const others = navigation.locator(
    '[role="treeitem"][data-session-id]:not([aria-current="page"])',
  );
  await expect(sessions).toHaveCount(3);
  await page.getByRole("button", { name: "Select sessions" }).click();
  const bar = page.getByRole("region", { name: "Selected sessions" });
  await bar.getByRole("button", { name: "Select all 3" }).click();
  await expect(bar).toContainText("3 selected");
  await bar.getByRole("button", { name: "Clear" }).click();
  await others.nth(0).click();
  await others.nth(1).click();
  await bar.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(bar).toContainText("Archived 2 of 2.");
  await expect(sessions).toHaveCount(1);

  await bar.getByRole("button", { name: "Done selecting" }).click();
  await page.getByRole("button", { name: "Archived sessions (2)" }).click();
  const archive = page.getByRole("dialog", { name: "Archived sessions" });
  await archive.getByRole("button", { name: "Select all 2" }).click();
  await archive.getByRole("button", { name: "Restore 2" }).click();
  await archive
    .getByRole("button", { name: "Close archived sessions" })
    .click();
  await expect(sessions).toHaveCount(3);

  await page.getByRole("button", { name: "Select sessions" }).click();
  await others.nth(0).click();
  await others.nth(1).click();
  await bar.getByRole("button", { name: "Delete…" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete 2 sessions?" });
  await confirm.getByRole("button", { name: "Delete 2" }).click();
  await expect(bar).toContainText("Deleted 2 of 2.");
  await expect(sessions).toHaveCount(1);
  expect(deletes()).toHaveLength(2);
});
