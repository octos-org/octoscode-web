import { expect, test, type Page } from "@playwright/test";
import { connect, startSession } from "./fixture-session";
import { interceptRequests, sendEnvelope, sendResult } from "./wire";
import { stopButton } from "./sessions";
import { axeViolations } from "./axe";

async function start(page: Page) {
  await startSession(page, "/workspace/ux-review");
  const composer = page.getByRole("textbox", { name: "Message Octos" });
  await expect(composer).toBeVisible();
  // Upstream's fixture handed every freshly opened Session a canned demo
  // transcript, so waiting for `.markdown-body` doubled as "the workspace
  // finished attaching". Our Sessions are durable records: a brand-new one
  // starts with an empty transcript, so the equivalent readiness signal is the
  // conversation surface being mounted and the composer no longer disabled by
  // the launch transition / pending navigation.
  await expect(
    page.getByRole("region", { name: "Conversation", exact: true }),
  ).toBeVisible();
  await expect(composer).toBeEnabled();
}

async function holdTurns(page: Page) {
  const sent: { input: { text: string }[]; media?: unknown[] }[] = [];
  let emit: ((type: string, data: Record<string, unknown>) => void) | undefined;
  let cursor = 100;
  await interceptRequests(page, (request, socket) => {
    if (request.method !== "turn/start") return;
    sent.push(request.params);
    sendResult(socket, request.id, { accepted: true });
    let seq = 0;
    emit = (type, data) =>
      sendEnvelope(
        socket,
        request.params,
        { thread: request.params.turn_id, seq: ++seq, cursor: ++cursor },
        type,
        data,
      );
    return true;
  });
  return {
    sent,
    emit: (type: string, data: Record<string, unknown>) => emit!(type, data),
  };
}

test("IME confirmation and multiline editing never send; queued messages can be removed", async ({
  page,
}) => {
  const turns = await holdTurns(page);
  await start(page);
  const input = page.getByRole("textbox", { name: "Message Octos" });
  await expect(input).toBeFocused();
  await input.fill("检查中文输入");
  await input.dispatchEvent("keydown", {
    key: "Enter",
    code: "Enter",
    isComposing: true,
  });
  await expect(input).toHaveValue("检查中文输入");
  expect(turns.sent).toHaveLength(0);
  await input.press("Shift+Enter");
  await input.press("Alt+Enter");
  await expect(input).toHaveValue("检查中文输入\n\n");
  expect(turns.sent).toHaveLength(0);
  await input.press("Enter");
  await expect.poll(() => turns.sent.length).toBe(1);
  await expect(stopButton(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Queue prompt" })).toHaveCount(
    0,
  );
  await input.fill("queued message one");
  await input.press("Enter");
  await input.fill("queued message two");
  await input.press("Enter");
  const queue = page.getByRole("region", { name: "Queued prompts" });
  await expect(queue).toContainText("2 queued");
  await queue.getByRole("button", { name: "Remove queued prompt 1" }).click();
  await expect(queue).not.toContainText("queued message one");
  await expect(queue).toContainText("queued message two");
  await queue.getByRole("button", { name: "Remove queued prompt 1" }).click();
  await expect(queue).toHaveCount(0);
  turns.emit("turn_terminal", { outcome: "completed" });
  await expect(stopButton(page)).toHaveCount(0);
  expect(turns.sent).toHaveLength(1);
});

test("protects a running turn from closing the tab and removes the warning on completion", async ({
  page,
}) => {
  const turns = await holdTurns(page);
  await start(page);
  const input = page.getByRole("textbox", { name: "Message Octos" });
  await input.fill("keep this running");
  await input.press("Enter");
  await expect.poll(() => turns.sent.length).toBe(1);
  const dialogPromise = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const dialog = await dialogPromise;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  expect(page.isClosed()).toBe(false);
  turns.emit("turn_terminal", { outcome: "completed" });
  await expect(stopButton(page)).toHaveCount(0);
  expect(
    await page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    }),
  ).toBe(false);
});

test("keeps the mobile composer on screen and makes navigation an accessible drawer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  const input = page.getByRole("textbox", { name: "Message Octos" });
  await input.fill("preserve my mobile draft");
  const box = await input.boundingBox();
  expect(box!.y + box!.height).toBeLessThan(844);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect(
    await page.evaluate(() => document.body.scrollHeight),
  ).toBeLessThanOrEqual(844);
  await expect(
    page.getByRole("complementary", { name: "Product navigation" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Open sessions" }).click();
  const drawer = page.getByRole("dialog", { name: "Sessions and workspaces" });
  await expect(drawer).toBeVisible();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(
      await drawer.evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true);
  }
  expect(await axeViolations(page, undefined, ["wcag2a", "wcag2aa"])).toEqual(
    [],
  );
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Open sessions" }),
  ).toBeFocused();
  await expect(input).toHaveValue("preserve my mobile draft");
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await axeViolations(page, undefined, ["wcag2a", "wcag2aa"])).toEqual(
    [],
  );
  await page.screenshot({ path: test.info().outputPath("mobile-dark.png") });
  await page.setViewportSize({ width: 320, height: 480 });
  const compactBox = await input.boundingBox();
  expect(compactBox!.y + compactBox!.height).toBeLessThan(480);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("an open folder dialog does not fake 'sessions unavailable' behind it", async ({
  page,
}) => {
  await connect(page);
  const hero = page.getByRole("region", {
    name: /Choose a workspace|Add workspace/,
  });
  await expect(hero).toBeVisible();
  await page
    .getByRole("button", { name: "Add workspace", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "Add workspace" });
  await expect(dialog).toBeVisible();
  // T-0743 F1: the hero slot stays empty behind the dialog; the bogus
  // "sessions unavailable" card belongs to a server that truly cannot start
  // sessions, not to an open picker.
  await expect(page.getByText("Coding sessions unavailable")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(hero).toBeVisible();
});

test("a failed turn retries its input once, then continues after tool activity", async ({
  page,
}) => {
  const turns = await holdTurns(page);
  await page.route("**/api/upload", (route) => {
    const id = Buffer.from(
      route.request().headers()["x-profile-id"] + "/agenda",
    ).toString("base64url");
    return route.fulfill({ json: [`up/${id}/agenda.txt`] });
  });
  await start(page);
  await page.getByLabel("Choose files to attach").setInputFiles({
    name: "agenda.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Agenda"),
  });
  await expect(
    page
      .getByRole("list", { name: "Attached files" })
      .locator('li[data-status="ready"]'),
  ).toHaveCount(1);
  const composer = page.getByRole("textbox", { name: "Message Octos" });
  await composer.fill("Draft the minutes");
  await composer.press("Enter");
  await expect.poll(() => turns.sent.length).toBe(1);
  const first = turns.sent[0]!;
  expect(first.media).toHaveLength(1);
  const echo = { text: first.input[0]!.text, files: first.media };
  const failure = {
    outcome: "errored",
    error: { code: "network", message: "Connection reset" },
  };
  turns.emit("user_message", echo);
  turns.emit("turn_terminal", failure);
  await page.getByRole("button", { name: "Retry this turn" }).click();
  await expect.poll(() => turns.sent.length).toBe(2);
  expect(turns.sent[1]).toMatchObject({
    input: first.input,
    media: first.media,
  });
  turns.emit("user_message", echo);
  turns.emit("tool_start", { tool_call_id: "change", name: "write_file" });
  turns.emit("tool_end", { tool_call_id: "change", status: "complete" });
  turns.emit("turn_terminal", failure);
  await expect(
    page.getByRole("button", { name: "Retry this turn" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Continue from here" }).last().click();
  await expect.poll(() => turns.sent.length).toBe(3);
  expect(turns.sent[2]!.input).not.toEqual(first.input);
  expect(turns.sent[2]!.media ?? []).toEqual([]);
});
