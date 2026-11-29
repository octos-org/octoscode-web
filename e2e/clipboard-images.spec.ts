import { expect, test } from "@playwright/test";
import { startSession } from "./fixture-session.ts";

test("two pasted screenshots with the same name and size keep their own previews and uploads", async ({
  page,
}) => {
  const names: string[] = [];
  await page.route("**/api/upload", async (route) => {
    const request = route.request();
    const name = /filename="([^"]+)"/.exec(request.postData()!)![1]!;
    names.push(name);
    const profile = request.headers()["x-profile-id"];
    const id = Buffer.from(`${profile}/${names.length}`).toString("base64url");
    await route.fulfill({ json: [`up/${id}/${name}`] });
  });
  await startSession(page, "/workspace/pasted-screenshots");

  const composer = page.getByRole("textbox", { name: "Message Octos" });
  const files = page.getByRole("list", { name: "Attached files" });
  for (const color of [20, 80]) {
    await composer.evaluate((element, red) => {
      const bytes = Uint8Array.from(
        atob("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="),
        (c) => c.charCodeAt(0),
      );
      bytes[16] = red;
      const data = new DataTransfer();
      data.items.add(new File([bytes], "image.gif", { type: "image/gif" }));
      element.dispatchEvent(
        new ClipboardEvent("paste", { bubbles: true, clipboardData: data }),
      );
    }, color);
  }
  await expect(files.locator('li[data-status="ready"]')).toHaveCount(2);
  expect(names.sort()).toEqual(["image (2).gif", "image.gif"]);
  const previews = files.locator("img");
  await expect(previews).toHaveCount(2);
  for (const preview of await previews.all())
    await expect(preview).toHaveJSProperty("naturalWidth", 1);
});
