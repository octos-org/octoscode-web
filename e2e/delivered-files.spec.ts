import { expect, test, type Page } from "@playwright/test";
import {
  connectAndStartWorkspace,
  FIXTURE_ORIGIN,
  openSessionId,
  previewDelivery,
} from "./fixture-session";
import { sendPrompt } from "./sessions";
import { sendError } from "./wire";

async function openConversation(page: Page, cwd: string): Promise<string> {
  await connectAndStartWorkspace(page, cwd);
  await sendPrompt(page, "Show the Markdown transcript surface");
  await expect(
    page.locator(".markdown-body").getByText("Raw HTML stays inert:"),
  ).toBeVisible();
  return openSessionId(page);
}

test("shows files the agent delivers, previews images, downloads them, and keeps them on reload", async ({
  page,
  request,
}) => {
  const sessionId = await openConversation(
    page,
    `/workspace/delivered-files-${Date.now()}`,
  );
  const deliver = async (name: string, caption = "") => {
    const response = await request.post(
      `${FIXTURE_ORIGIN}/__test__/deliver-file?session_id=${encodeURIComponent(sessionId)}&name=${encodeURIComponent(name)}&caption=${encodeURIComponent(caption)}`,
    );
    expect(response.ok()).toBe(true);
  };

  // A caption-less image delivery (most `send_file` calls) still shows up.
  await deliver("p20-art.png");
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

  await deliver("Single-Panel-Pilot-3p.pptx", "The pilot deck");
  await expect(page.getByText("The pilot deck")).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download Single-Panel-Pilot-3p.pptx" })
    .click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("Single-Panel-Pilot-3p.pptx");
  const saved = await download.path();
  const { readFile } = await import("node:fs/promises");
  expect(await readFile(saved!, "utf8")).toBe(
    "fixture Single-Panel-Pilot-3p.pptx",
  );
  // The server path is never shown as message text.
  await expect(page.getByText("Attachment:")).toHaveCount(0);

  // Hydrate after reload restores both deliveries. With the original source
  // gone and no size recorded at delivery, the image preview is sized from
  // its delivery-time copy under .artifacts/delivered/.
  const deliveredReads: string[] = [];
  const withoutSizes = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(withoutSizes);
    if (value === null || typeof value !== "object") return;
    const record = value as { type?: unknown; data?: { size_bytes?: number } };
    if (record.type === "file_attached" && record.data)
      record.data.size_bytes = 0;
    Object.values(record).forEach(withoutSizes);
  };
  await page.routeWebSocket("**/api/ui-protocol/ws**", (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((message) => {
      const frame = JSON.parse(String(message));
      if (frame.method === "session/files/read") {
        if (!frame.params.path.startsWith(".artifacts/delivered/")) {
          sendError(socket, frame.id, {
            code: -32004,
            message: "workspace file was not found",
            data: { kind: "workspace_file_not_found" },
          });
          return;
        }
        deliveredReads.push(frame.params.path);
      }
      server.send(message);
    });
    server.onMessage((message) => {
      const frame = JSON.parse(String(message));
      withoutSizes(frame);
      socket.send(JSON.stringify(frame));
    });
  });
  await page.reload();
  const reloaded = page.locator('[data-attachment="p20-art.png"]');
  await reloaded
    .getByRole("button", { name: "Preview p20-art.png", exact: true })
    .click();
  await expect(
    reloaded.locator('[data-artifact-kind="image"] img'),
  ).toBeVisible();
  expect(deliveredReads).toContainEqual(
    expect.stringMatching(
      /^\.artifacts\/delivered\/[0-9a-f]{32}\/p20-art\.png$/,
    ),
  );
  await expect(
    page.locator('[data-attachment="Single-Panel-Pilot-3p.pptx"]'),
  ).toBeVisible();
});

test("a keyboard download keeps focus on the button through success, repeat, and failure", async ({
  page,
}) => {
  const sessionId = await openConversation(
    page,
    `/workspace/download-focus-${Date.now()}`,
  );
  const { item } = await previewDelivery(
    page,
    sessionId,
    "focus-check.md",
    Buffer.from("focus check content"),
  );
  const downloadButton = item.getByRole("button", {
    name: "Download focus-check.md",
  });
  // Keyboard only: Tab from the preview toggle to Download, Enter activates.
  await item
    .getByRole("button", { name: "Hide preview for focus-check.md" })
    .focus();
  await page.keyboard.press("Tab");
  await expect(downloadButton).toBeFocused();

  const first = page.waitForEvent("download");
  await page.keyboard.press("Enter");
  expect((await first).suggestedFilename()).toBe("focus-check.md");
  await expect(downloadButton).toBeFocused();

  // A repeated download keeps focus and re-fetches the same bytes.
  const second = page.waitForEvent("download");
  await page.keyboard.press("Enter");
  expect((await second).suggestedFilename()).toBe("focus-check.md");
  await expect(downloadButton).toBeFocused();

  // A failed download reports the error and still keeps focus (no BODY drop).
  const failing = await page.request.post(
    `${FIXTURE_ORIGIN}/__test__/deliver-file?session_id=${encodeURIComponent(sessionId)}&name=focus-broken.md&failread=1`,
  );
  expect(failing.ok()).toBe(true);
  const broken = page.locator('[data-attachment="focus-broken.md"]');
  const brokenDownload = broken.getByRole("button", {
    name: "Download focus-broken.md",
  });
  await brokenDownload.focus();
  await page.keyboard.press("Enter");
  await expect(
    broken.getByText("This file could not be loaded."),
  ).toBeVisible();
  await expect(brokenDownload).toBeFocused();
});
