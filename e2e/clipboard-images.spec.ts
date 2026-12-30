import { observeUploads } from "./core-variants";
import { expect, test } from "@playwright/test";
import { messageBox, startSession, pasteClipboard } from "./fixture-session.ts";

test("two pasted screenshots with the same name and size keep their own previews and uploads", async ({
  page,
}) => {
  const names = await observeUploads(page);
  await startSession(page, "/workspace/pasted-screenshots");

  const composer = messageBox(page);
  const files = page.getByRole("list", { name: "Attached files" });
  for (const color of [20, 80]) {
    await pasteClipboard(composer, { red: color });
  }
  await expect(files.locator('li[data-status="ready"]')).toHaveCount(2);
  expect(names.sort()).toEqual(["image (2).gif", "image.gif"]);
  const previews = files.locator("img");
  await expect(previews).toHaveCount(2);
  for (const preview of await previews.all())
    await expect(preview).toHaveJSProperty("naturalWidth", 1);
});
