import {
  BROWSE_TOKEN,
  folderPicker,
  openFolderPicker,
} from "./workspace-picker";
import { messageBox, connectZh } from "./fixture-session";
import { expect, test } from "@playwright/test";

/**
 * T-0875 (N73): browsing to a folder Core reserves for Chat workspaces whose
 * path does NOT look like /home|Users/<name> must show the typed refusal in
 * the browse view — before this fix the refusal vanished there. The typed
 * path stays editable and choosing another folder must still work; the
 * reserved boundary itself is unchanged.
 */
test("browse shows the reserved refusal, keeps the path, and recovers (N73)", async ({
  page,
}) => {
  const picker = await openFolderPicker(page);
  await picker.up(2);
  await picker.folder("tmp").click();
  await picker.folder("t0875-home").click();
  await picker.use.click();

  // The typed refusal appears in the browse view instead of vanishing.
  const refusal = page.getByRole("alert");
  await expect(refusal).toContainText("protected Chat workspace");
  // The browser stays usable — the refusal is not an empty session and the
  // client did not auto-swap folders. Siblings sit one level up.
  await picker.parent.click();
  await expect(picker.folder("t0875-safe")).toBeVisible();

  // The typed path is preserved for the manual form.
  await page.getByRole("button", { name: "Enter path manually" }).click();
  const form = page.getByRole("region", { name: /Add workspace/ });
  await expect(form.getByLabel("Server workspace path")).toHaveValue(
    "/tmp/t0875-home",
  );
  await picker.browse.click();
  // Browsing reopens at the refused path; its parent is /tmp itself.
  await picker.parent.click();

  // A plain (non-reserved) refusal is shown the same way.
  await picker.folder("t0875-broken").click();
  await picker.use.click();
  await expect(page.getByRole("alert")).toContainText(
    "workspace validation failed",
  );

  // Recovery: a normal folder opens the coding session.
  await picker.parent.click();
  await picker.folder("t0875-safe").click();
  await picker.use.click();
  await expect(messageBox(page)).toBeEnabled();
});

test.describe("zh", () => {
  test.use({ locale: "zh-CN", viewport: { width: 390, height: 844 } });
  test("390px zh browse shows the localized reserved reason (N73)", async ({
    page,
  }) => {
    await connectZh(page, BROWSE_TOKEN);
    const picker = folderPicker(page, "zh");
    await expect(picker.surface).toBeVisible();
    await picker.up(2);
    await picker.folder("tmp").click();
    await picker.folder("t0875-home").click();
    await picker.use.click();
    const refusal = page.getByRole("alert");
    await expect(refusal).toContainText("受保护的 Chat 工作区");
    await expect(
      page.getByRole("button", { name: "手动输入路径" }),
    ).toBeVisible();
  });
});
