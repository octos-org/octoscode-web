import {
  connectWorkspacePicker,
  folderPicker,
  openFolderPicker,
} from "./workspace-picker";
import { expect, test } from "@playwright/test";
import { FIXTURE_TOKEN } from "./fixture-session";
import { composer } from "./sessions";
import { axeViolations } from "./axe";

/**
 * WEB-WORKSPACE-BROWSER-CONTRACT-5000 — browsing the SERVER's folders from the
 * Add workspace form. The fixture advertises the feature only to the browsing
 * token, so the same file covers the feature-absent path with another token.
 */

test("browses the server's folders, drills in and out, and reports what the server hid", async ({
  page,
}) => {
  const picker = await openFolderPicker(page);
  await expect(
    page.getByRole("button", { name: "Enter path manually" }),
  ).toBeVisible();

  // An empty path box opens on the server's OWN working directory.
  await expect(picker.path).toHaveText("/srv/fixture");
  // `hidden_skipped` is reported honestly rather than silently swallowed.
  await expect(page.locator('[data-browse-notice="true"]')).toContainText(
    "2 hidden folders aren't shown.",
  );

  // Drill in.
  await picker.folder("Projects").click();
  await expect(picker.path).toHaveText("/srv/fixture/Projects");
  await expect(picker.folder("octoscode-web")).toBeVisible();

  // …and back out through the parent affordance.
  await picker.parent.click();
  await expect(picker.path).toHaveText("/srv/fixture");

  // The way up is disabled at a root, never a dead control that does nothing.
  await picker.folder("archive").click();
  await expect(picker.path).toHaveText("/srv/fixture/archive");
  await expect(page.locator('[data-browse-notice="true"]')).toContainText(
    "Only the first 1 folders are shown.",
  );
  await picker.up(3);
  await expect(picker.path).toHaveText("/");
  await expect(picker.parent).toBeDisabled();

  expect(await axeViolations(page, '[data-workspace-browser="true"]')).toEqual(
    [],
  );
});

test("shows no Browse affordance at all when the server does not advertise the feature", async ({
  page,
}) => {
  const form = await connectWorkspacePicker(page, FIXTURE_TOKEN);
  await expect(form.getByLabel("Server workspace path")).toBeVisible();
  await expect(
    form.getByRole("button", { name: "Browse server folders" }),
  ).toHaveCount(0);
  await expect(page.locator("[data-workspace-browse]")).toHaveCount(0);
  await expect(form.getByText("Browse", { exact: false })).toHaveCount(0);
  await expect(folderPicker(page).surface).toHaveCount(0);

  // The typed-path form still works exactly as it did before the feature.
  await form.getByLabel("Server workspace path").fill("/workspace/no-browse");
  await form.getByRole("button", { name: "Start session" }).click();
  await expect(composer(page)).toBeEnabled();
});
