import { deferred } from "../apps/web/src/test-fixtures/deferred";
import { expect, test, type Page } from "@playwright/test";
import { messageBox, startSession } from "./fixture-session.ts";
import { interceptRequests, sendResult } from "./wire.ts";
import { holdTerminals, postFixture } from "./fixture-controls";
import { stopButton } from "./sessions";
import { observeSent } from "./turn-observers";

const settings = (page: Page) =>
  page.getByRole("group", { name: "Message settings" });

test("a phone draft can retry dictation after a speech network error", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "enumerateDevices", {
      value: async () => [{ kind: "audioinput" }],
    });
    let offline = true;
    class Recognition {
      onerror!: (event: { error: string }) => void;
      onstart!: () => void;
      start() {
        if (offline) {
          offline = false;
          this.onerror({ error: "network" });
        } else {
          this.onstart();
        }
      }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: Recognition });
  });
  await startSession(page, "/workspace/phone-dictation");
  await messageBox(page).fill("Meeting notes");
  const mic = page.getByRole("button", { name: "Hold to talk" });
  await mic.press("Space");
  await mic.focus();
  await page.keyboard.down("Space");
  await expect(
    page.getByRole("button", { name: "Release to finish" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.up("Space");
  await expect(messageBox(page)).toHaveValue("Meeting notes");
});

test("another folder starts a new session that keeps the unsent text", async ({
  page,
}) => {
  await startSession(page, "/workspace/composer-first");
  const composer = messageBox(page);

  // Cancelling the picker drops the carry.
  await composer.fill("Not this time");
  await settings(page)
    .getByRole("button", { name: /^Folder / })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel" })
    .click();

  await composer.fill("Summarise the sales data");
  await settings(page)
    .getByRole("button", { name: /^Folder / })
    .click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("button", { name: "Add workspace" }).click();
  await picker
    .getByLabel("Server workspace path")
    .fill("/workspace/composer-second");
  await picker.getByLabel("Server workspace path").press("Enter");
  await expect(
    settings(page).getByRole("button", { name: /^Folder / }),
  ).toContainText("composer-second");
  await expect(composer).toHaveValue("Summarise the sales data");
});

test("sending waits for the upload and stopping returns the draft and file to send again", async ({
  page,
  request,
}) => {
  const prompt = "Clean this up";
  let uploads = 0;
  const upload = deferred<void>();
  await page.route("**/api/upload", async (route) => {
    uploads++;
    await upload.promise;
    const profile = route.request().headers()["x-profile-id"];
    await route.fulfill({
      json: [
        `up/${Buffer.from(`${profile}/sales`).toString("base64url")}/sales.csv`,
      ],
    });
  });
  const turnStarts = observeSent(page, "turn/start");
  await startSession(page, "/workspace/composer-send-files");
  const composer = messageBox(page);

  const tray = page.getByRole("list", { name: "Attached files" });
  const ready = tray.locator('li[data-status="ready"]');
  const chooser = page.waitForEvent("filechooser");
  await settings(page)
    .getByRole("button", { name: "Attach files", exact: true })
    .click();
  await (
    await chooser
  ).setFiles({
    name: "sales.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("a,b\n1,2\n"),
  });
  await expect(tray.locator('li[data-status="uploading"]')).toHaveCount(1);

  await composer.press("Enter");
  await expect(page.locator(".composer")).toContainText(
    "Tell Octos what to do with the attached files.",
  );
  await composer.fill(prompt);
  await composer.press("Enter");
  await expect(page.locator(".composer")).toContainText(
    "Some files aren't uploaded yet.",
  );
  expect(turnStarts()).toEqual([]);
  await expect(composer).toHaveValue(prompt);

  upload.resolve();
  await expect(ready).toHaveCount(1);
  await expect(page.locator(".composer")).not.toContainText(
    "Some files aren't uploaded yet.",
  );
  await holdTerminals(request);
  try {
    await composer.press("Enter");
    await expect.poll(() => turnStarts().length).toBe(1);
    await expect(composer).toHaveValue("");
    await expect(tray).toHaveCount(0);
    const message = page.locator("article").filter({ hasText: prompt });
    await expect(message).toContainText("sales.csv");
    // A short message must not squeeze the file row onto two lines.
    const preview = await message
      .getByRole("button", { name: "Preview" })
      .boundingBox();
    const download = await message
      .getByRole("button", { name: /^Download / })
      .boundingBox();
    expect(download!.y).toBe(preview!.y);
    await stopButton(page).click();
    await expect(composer).toHaveValue(prompt);
    await expect(ready).toContainText("sales.csv");

    await composer.press("Enter");
    await expect.poll(() => turnStarts().length).toBe(2);
    const [first, second] = turnStarts();
    expect(first!.media).toHaveLength(1);
    expect(second).toMatchObject({
      input: [{ text: prompt }],
      media: first!.media,
    });
    expect(uploads).toBe(1);
  } finally {
    await postFixture(request, "terminal/reset");
  }
});

test("a refused presentation can reference only a file chosen in the workspace", async ({
  page,
}) => {
  const name = "旧稿.pptx";
  const path = "docs/" + name;
  const draft = "Revise slide two.";
  let available = false;
  let uploads = 0;
  let turns = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/upload") uploads++;
  });
  await interceptRequests(page, (request, socket) => {
    if (request.method === "turn/start") turns++;
    if (
      request.method === "session/files.list" &&
      request.params.prefix === "docs"
    ) {
      sendResult(socket, request.id, {
        files: available ? [{ filename: name, path, kind: "file" }] : [],
      });
      return true;
    }
  });
  await startSession(page, "/workspace/file-tree-office");
  const composer = messageBox(page);
  await composer.fill(draft);
  await page.getByLabel("Choose files to attach").setInputFiles({
    name,
    mimeType: "application/octet-stream",
    buffer: Buffer.from("local copy"),
  });
  const choose = page.getByRole("button", {
    name: "Choose from current workspace",
  });
  await expect(choose).toBeVisible();
  await choose.click();
  await expect(
    page.getByText("No matching files.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(composer).toBeFocused();
  await expect(composer).toHaveValue(draft);
  available = true;
  await choose.click();
  await expect(composer).toHaveValue(draft);
  await page.getByRole("option", { name: path }).click();
  await expect(composer).toHaveValue(draft + ' @"docs/旧稿.pptx" ');
  expect({ uploads, turns }).toEqual({ uploads: 0, turns: 0 });
});
