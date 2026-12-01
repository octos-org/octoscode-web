import { expect, test, type WebSocketRoute } from "@playwright/test";
import { messageBox, startSession } from "./fixture-session";
import { sendResult } from "./wire";
import { observeSent } from "./turn-observers";
import { stopButton } from "./sessions";

test("reload restores exact unsent text without dispatching it, and sent drafts stay cleared", async ({
  page,
}) => {
  const starts = observeSent(page, "turn/start");
  await startSession(page, "/workspace/draft-recovery");
  const input = messageBox(page);
  const text = "  尚未发送的审阅说明 👩🏽‍💻\n\n保留最后的空白  ";
  await input.fill(text);
  await expect
    .poll(() => page.evaluate(() => JSON.stringify(localStorage)))
    .toContain("尚未发送");
  await page.reload();
  await expect(input).toHaveValue(text);
  expect(starts()).toHaveLength(0);
  await input.press("Enter");
  await expect.poll(() => starts().length).toBe(1);
  await expect(input).toHaveValue("");
  await expect(stopButton(page)).toBeHidden();
  await page.reload();
  await expect(input).toHaveValue("");
  expect(starts()).toHaveLength(1);
});

test("a message sent while Octos is unreachable waits, survives reload, and goes out once on Send", async ({
  page,
}) => {
  // N79: the socket stays down until the test lets it back.
  let offline = false;
  const sockets: WebSocketRoute[] = [];
  await page.routeWebSocket("**/api/ui-protocol/ws**", (socket) => {
    if (offline) return void socket.close();
    sockets.push(socket);
    const server = socket.connectToServer();
    socket.onMessage((message) => server.send(message));
  });
  const starts = observeSent(page, "turn/start");
  await startSession(page, "/workspace/offline-hold");
  const input = messageBox(page);
  offline = true;
  for (const socket of sockets) await socket.close();
  await expect(page.getByText("Reconnecting to Octos")).toBeVisible();
  await input.fill("Written and sent while offline");
  await input.press("Enter");
  const held = page.getByRole("region", { name: "1 waiting to send" });
  await expect(held).toContainText("Written and sent while offline");
  await expect(input).toHaveValue("");
  await expect(
    held.getByRole("button", { name: "Send waiting message 1" }),
  ).toBeDisabled();
  offline = false;
  await page.reload();
  await expect(held).toContainText("Connected. Nothing is sent until");
  expect(starts()).toHaveLength(0);
  await held.getByRole("button", { name: "Send waiting message 1" }).click();
  await expect.poll(() => starts().length).toBe(1);
  expect(starts()[0]).toMatchObject({
    input: [{ kind: "text", text: "Written and sent while offline" }],
  });
  await expect(held).toHaveCount(0);
  await page.reload();
  await expect(input).toBeEnabled();
  await expect(held).toHaveCount(0);
  expect(starts()).toHaveLength(1);
});

test("a Ctrl+K palette command keeps an unsent plain-text draft; a typed command still consumes its own", async ({
  page,
}) => {
  const forks = observeSent(page, "session/fork");
  const rollbacks = observeSent(page, "session/rollback");
  const branches = page.getByRole("dialog", { name: "Session branches" });
  await startSession(page, "/workspace/draft-command-guard");
  const input = messageBox(page);
  const text = "DRAFT_PARENT_KEEP 未发送的审阅意见";
  await input.fill(text);
  const palette = page.getByRole("dialog", { name: "Search and commands" });

  const forkDialog = page.getByRole("dialog", { name: "Fork conversation" });
  const rewindDialog = page.getByRole("dialog", {
    name: "Rewind conversation",
  });
  async function choose(command: RegExp) {
    await page.keyboard.press("Control+k");
    await palette.getByRole("option", { name: command }).click();
  }
  for (const [command, dialog] of [
    [/^\/fork\b/, forkDialog],
    [/^\/rewind\b/, rewindDialog],
  ] as const) {
    await choose(command);
    await expect(dialog).toBeVisible();
    await expect(page.locator(".composer textarea")).toHaveValue(text);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(input).toHaveValue(text);
  }
  expect(forks()).toHaveLength(0);
  await choose(/^\/fork\b/);
  await forkDialog.getByLabel("New conversation name").fill("draft-guard");
  await forkDialog
    .getByRole("button", { name: "Create conversation fork" })
    .click();
  await expect.poll(() => forks().length).toBe(1);
  await forkDialog.getByRole("button", { name: "Close history" }).click();
  const branchMenu = page.getByRole("button", {
    name: "Branches",
    exact: true,
  });
  await branchMenu.click();
  await branches.getByRole("button", { name: /draft-guard/ }).click();
  await expect(input).toHaveValue("");
  await branchMenu.click();
  await branches
    .getByRole("listitem")
    .getByRole("button", { disabled: false })
    .click();
  await expect(input).toHaveValue(text);

  await input.fill("/rewind");
  await input.press("Enter");
  await expect(rewindDialog).toBeVisible();
  await expect(page.locator(".composer textarea")).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(rewindDialog).toBeHidden();
  expect(rollbacks()).toHaveLength(0);
});

test("editing a sent message keeps the old turn on its own branch", async ({
  page,
}) => {
  const starts = observeSent(page, "turn/start");
  const rewinds = observeSent(page, "session/rollback");
  await startSession(page, "/workspace/edit-resend");
  const input = messageBox(page);
  await input.fill("Original instruction");
  await input.press("Enter");
  await expect.poll(() => starts().length).toBe(1);
  await expect(stopButton(page)).toBeHidden();
  const row = page
    .locator(".entry-user")
    .filter({ hasText: "Original instruction" });
  await input.fill("Unsent original draft");
  await row.getByRole("button", { name: "Edit and resend" }).click();
  await page.getByRole("button", { name: "Edit in new branch" }).click();
  await expect(input).toHaveValue("Original instruction");
  await expect(row).toHaveCount(0);
  expect(rewinds()).toHaveLength(1);
  expect(starts()).toHaveLength(1);
  await input.fill("Revised instruction");
  await input.press("Enter");
  await expect.poll(() => starts().length).toBe(2);
  await expect(stopButton(page)).toBeHidden();
  await page.getByRole("button", { name: "Branches", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Session branches" })
    .getByRole("listitem")
    .getByRole("button", { disabled: false })
    .click();
  await expect(row).toBeVisible();
  await expect(input).toHaveValue("Unsent original draft");
  await expect(
    page.locator(".entry-user").filter({ hasText: "Revised instruction" }),
  ).toHaveCount(0);
});

test("on a 390px phone, Fork opens from More actions, Open fork switches branches, and the header stays overlap-free", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startSession(page, "/workspace/phone-fork");
  await page.getByRole("button", { name: "More actions", exact: true }).click();
  await page
    .getByRole("menu", { name: "Conversation actions" })
    .getByRole("menuitem", { name: "Fork conversation…" })
    .click();
  const forkDialog = page.getByRole("dialog", { name: "Fork conversation" });
  await forkDialog.getByLabel("New conversation name").fill("phone-branch");
  await forkDialog
    .getByRole("button", { name: "Create conversation fork" })
    .click();
  await forkDialog.getByRole("button", { name: "Open fork" }).click();
  await expect(forkDialog).toHaveCount(0);
  const branchesBtn = page.getByRole("button", {
    name: "Branches",
    exact: true,
  });
  await expect(branchesBtn).toBeVisible();
  const layout = await page.evaluate(() => {
    const header = document.querySelector("header")!;
    const rects = [...header.querySelectorAll("button")].map((b) =>
      b.getBoundingClientRect(),
    );
    let overlaps = 0;
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]!,
          b = rects[j]!;
        if (
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
        )
          overlaps++;
      }
    }
    return { overflow: header.scrollWidth - header.clientWidth, overlaps };
  });
  expect(layout).toEqual({ overflow: 0, overlaps: 0 });
  await branchesBtn.click();
  await expect(
    page
      .getByRole("dialog", { name: "Session branches" })
      .locator('button[aria-current="page"]'),
  ).toContainText("phone-branch");
});

test("opens the branch list for a fork made by another client", async ({
  page,
}) => {
  const cwd = "/workspace/remote-fork";
  let parent = "";
  await page.routeWebSocket("**/api/ui-protocol/ws**", (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((raw) => {
      const { id, method, params } = JSON.parse(String(raw));
      if (method === "session/open" && params.cwd === cwd)
        parent = params.session_id;
      if (method === "session/list" && params.cwd === cwd && parent) {
        const child = params.profile_id + ":api:remote-branch";
        sendResult(socket, id, {
          workspace_root: cwd,
          profile_id: params.profile_id,
          fork_origins_complete: true,
          sessions: [
            { id: parent, message_count: 7 },
            {
              id: child,
              message_count: 2,
              fork_origin: {
                parent_session_id: parent,
                copied_messages: 2,
                after_turn: 5,
              },
            },
          ],
        });
      } else server.send(raw);
    });
  });
  await startSession(page, cwd);
  await page.getByRole("button", { name: "Branches", exact: true }).click();
  const branch = page
    .getByRole("dialog", { name: "Session branches" })
    .getByRole("button", { name: /remote-branch/ });
  await expect(branch).toContainText("After turn 5");
  await expect(branch).toBeEnabled();
});
