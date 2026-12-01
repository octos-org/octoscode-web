import { postFixture } from "./fixture-controls";
import { expect, test } from "@playwright/test";
import { authenticate, startSession } from "./fixture-session.ts";
import { composer, sendPrompt } from "./sessions.ts";
import { observeSent } from "./turn-observers.ts";

// The fixture lists folders (and so can say one is gone) only for this token.
const BROWSE_TOKEN = "workspace-browse-e2e-token";

// N83: recent workspaces follow the user into a new tab, name each one's
// newest session, mark a folder the server no longer has, and drop it from
// the list without deleting anything on the server.
test("a new tab lists recent workspaces, marks a missing one, and opens the newest session", async ({
  page,
  context,
  request,
}) => {
  const notes = "/srv/fixture/Projects/notes";
  const gone = `/srv/fixture/gone-run${test.info().retry}`;
  await postFixture(
    request,
    `session-list/scoped?workspace=${encodeURIComponent(notes)}`,
  );
  await startSession(page, gone, BROWSE_TOKEN);
  await sendPrompt(page, "Gone task");
  await page.getByRole("button", { name: "Add workspace" }).first().click();
  const add = page.getByRole("dialog");
  const manual = add.getByRole("button", { name: "Enter path manually" });
  if (await manual.isVisible()) await manual.click();
  await add.getByLabel("Server workspace path").fill(notes);
  await add.getByLabel("Server workspace path").press("Enter");
  await expect(page.getByText(notes, { exact: true }).first()).toBeVisible();
  await sendPrompt(page, "Notes task");
  await expect(composer(page)).toBeEnabled({ timeout: 30_000 });

  const tab = await context.newPage();
  const deletes = observeSent(tab, "session/delete");
  await tab.goto("/");
  await authenticate(tab, BROWSE_TOKEN);
  const recent = tab.getByRole("list", { name: "Recent workspace paths" });
  const notesRow = recent.getByRole("listitem").filter({ hasText: notes });
  const goneRow = recent.getByRole("listitem").filter({ hasText: gone });
  // The fixture titles every listed session "New coding session".
  await expect(notesRow).toContainText("Latest: New coding session");
  await expect(goneRow).toContainText("Folder not found on the server");
  await expect(goneRow.getByRole("button").first()).toBeDisabled();
  // Most recently used first.
  await expect(recent.getByRole("listitem").first()).toContainText(notes);

  await goneRow
    .getByRole("button", { name: /^Remove .* from recent workspaces$/ })
    .click();
  await expect(goneRow).toHaveCount(0);
  expect(deletes()).toEqual([]);

  await notesRow.getByRole("button").first().click();
  await expect(tab.getByText(notes, { exact: true }).first()).toBeVisible();
  await expect(tab.getByText("Notes task").first()).toBeVisible();
  await expect(composer(tab)).toBeEnabled();
});
