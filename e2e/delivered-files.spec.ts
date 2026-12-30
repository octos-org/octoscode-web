import {
  deliverFile,
  connectAndStartWorkspace,
  openSessionId,
  openAttachmentPreview,
} from "./fixture-session";

import { expect, test, type Page } from "@playwright/test";
import { sendPrompt } from "./sessions";
import { archivedDeliveries } from "./core-variants";

async function openConversation(page: Page, cwd: string): Promise<string> {
  await connectAndStartWorkspace(page, cwd);
  await sendPrompt(page, "Show the Markdown transcript surface");
  // prettier-ignore
  await expect(page.locator(".markdown-body").getByText("Raw HTML stays inert:"),).toBeVisible();
  return openSessionId(page);
}

test("shows files the agent delivers, previews images, downloads them, and keeps them on reload", async ({
  page,
  request,
}) => {
  // prettier-ignore
  const sessionId = await openConversation(page, `/workspace/delivered-files-${Date.now()}`,);

  // A caption-less image delivery (most `send_file` calls) still shows up.
  await deliverFile(request, sessionId, "p20-art.png", { caption: "" });
  const image = page.locator('[data-attachment="p20-art.png"]');
  await expect(image).toBeVisible();
  await expect(image.getByRole("img", { name: "p20-art.png" })).toBeVisible();
  await expect
    .poll(() =>
      image
        .getByRole("img")
        .evaluate((node) => (node as HTMLImageElement).naturalWidth),
    )
    .toBe(1);

  await deliverFile(request, sessionId, "Single-Panel-Pilot-3p.pptx", {
    caption: "The pilot deck",
  });
  await expect(page.getByText("The pilot deck")).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download Single-Panel-Pilot-3p.pptx" })
    .click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("Single-Panel-Pilot-3p.pptx");
  const saved = await download.path();
  const { readFile } = await import("node:fs/promises");
  // prettier-ignore
  expect(await readFile(saved!, "utf8")).toBe("fixture Single-Panel-Pilot-3p.pptx",);
  // The server path is never shown as message text.
  await expect(page.getByText("Attachment:")).toHaveCount(0);

  // Hydrate after reload restores both deliveries. With the original source
  // gone and no size recorded at delivery, the image preview is sized from
  // its delivery-time copy under .artifacts/delivered/.
  const deliveredReads = await archivedDeliveries(page);
  await page.reload();
  const { item: reloaded } = await openAttachmentPreview(page, "p20-art.png");
  // prettier-ignore
  await expect(reloaded.locator('[data-artifact-kind="image"] img'),).toBeVisible();
  expect(deliveredReads).toContainEqual(
    expect.stringMatching(
      /^\.artifacts\/delivered\/[0-9a-f]{32}\/p20-art\.png$/,
    ),
  );
  // prettier-ignore
  await expect(page.locator('[data-attachment="Single-Panel-Pilot-3p.pptx"]'),).toBeVisible();
});
