import { expect, test, type Page } from "@playwright/test";
import { hidden, instrument } from "./attention-probe";
import { axeViolations } from "./axe";
import {
  FIXTURE_TOKEN,
  openLink,
  openSessionId,
  runFolder,
  startSession,
} from "./fixture-session";
import { holdPermissionReceipt } from "./permission-receipt";
import {
  expectCurrentRow,
  productNavigation,
  selectedSessionId,
  selectSession,
  sessionRow,
  stopButton,
} from "./sessions";
import { disconnect } from "./fixture-controls";
import { observeFrames } from "./turn-observers";
import {
  CHAT_FEATURES,
  chatRow,
  composer,
  expectMode,
  FLAG,
  modeButton,
  modeSwitch,
  newChat,
  TOKEN,
  turnFlagOn,
} from "./two-modes";
import { interceptRequests, sendError, sendResult } from "./wire";

const WCAG_AA = ["wcag2a", "wcag2aa"];

const unconfirmedPermission =
  "The server hasn't confirmed this chat's permission change.";
const permissionNotice = (page: Page, text: string) =>
  page
    .getByRole("region", { name: "File outputs", exact: true })
    .getByRole("paragraph")
    .filter({ hasText: text });

test("sidebar follows an empty history page and opens the matching chat", async ({
  page,
}) => {
  await turnFlagOn(page);
  await page.routeWebSocket("**/api/ui-protocol/ws**", (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((message) => {
      const { method, id, params } = JSON.parse(String(message));
      if (method !== "session/history/search") {
        server.send(message);
        return;
      }
      expect(params.scope).toEqual({ work_mode: "chat" });
      const profile = params.profile_id;
      sendResult(
        socket,
        id,
        params.cursor === "next"
          ? {
              matches: [
                {
                  id: profile + ":api:web-chat-outline",
                  profile_id: profile,
                  workspace_root: "/srv/chats/" + profile + "/chat-outline",
                  work_mode: "chat",
                  title: "Talk outline",
                  matched: "assistant",
                  excerpt: "The opaline sample",
                },
              ],
              incomplete: false,
              next_cursor: null,
            }
          : { matches: [], incomplete: false, next_cursor: "next" },
      );
    });
    server.onMessage((message) => {
      const frame = JSON.parse(String(message));
      const caps =
        frame.result?.capabilities ?? frame.result?.opened?.capabilities;
      caps?.supported_methods.push("session/history/search");
      socket.send(JSON.stringify(frame));
    });
  });
  const frames = observeFrames(page);
  await startSession(page, runFolder("history-search"), TOKEN);
  await modeButton(page, "Chat").click();
  const nav = productNavigation(page);
  await nav.getByRole("button", { name: "Search sessions" }).click();
  await nav.getByRole("textbox", { name: "Search sessions" }).fill("opaline");
  const hit = nav
    .getByRole("treeitem")
    .filter({ hasText: "The opaline sample" });
  await hit.click();
  expect(frames.calls("session/open").at(-1)?.params?.cwd).toMatch(
    /\/chat-outline$/,
  );
});

test("Chat and Code keep their own lists and selections, across notifications, reloads and a phone", async ({
  browser,
  page,
  request,
}) => {
  await turnFlagOn(page);
  await instrument(page, "granted", true);
  const frames = observeFrames(page);
  await startSession(page, runFolder("two-modes"), TOKEN);
  const navigation = productNavigation(page);
  const codeId = await selectedSessionId(navigation);

  // Code: the project Session, no chats.
  await expectMode(page, "Code");
  await expect(chatRow(page, "Weekly notes draft")).toHaveCount(0);
  // Office and general templates belong to Chat now (proposal §3).
  await expect(page.getByText("Write a weekly report")).toHaveCount(0);

  // Keyboard: Chat sits before Code in the tab order and Enter switches.
  await modeButton(page, "Code").focus();
  await page.keyboard.press("Shift+Tab");
  await expect(modeButton(page, "Chat")).toBeFocused();
  await page.keyboard.press("Enter");
  await expectMode(page, "Chat");
  // Nothing of Chat's is selected yet: its home, not the Code Session.
  await expect(
    page.getByRole("heading", { name: "Chat", level: 1 }),
  ).toBeVisible();
  await expect(composer(page)).toBeHidden();
  await expect(sessionRow(navigation, codeId)).toHaveCount(0);
  await expect(navigation.getByRole("treeitem")).toHaveText([
    /Weekly notes draft/,
    /Talk outline/,
  ]);

  await navigation.getByRole("button", { name: "Search sessions" }).click();
  const search = navigation.getByRole("textbox", { name: "Search sessions" });
  await search.fill("keynote");
  await chatRow(page, "Talk outline").click();
  await search.press("Escape");
  await expect(composer(page)).toBeEnabled();
  expect(frames.calls("session/open").at(-1)?.params?.cwd).toMatch(
    /^\/srv\/chats\/[^/]+\/chat-outline$/,
  );

  const outline = chatRow(page, "Talk outline");
  await modeButton(page, "Code").click();
  await expectCurrentRow(sessionRow(navigation, codeId));
  // No chat leaks into Code: no folder of its own, no "continue" to it.
  await expect(navigation.locator("[data-session-id]")).toHaveCount(1);
  await expect(page.getByText(/chat-(notes|outline)/)).toHaveCount(0);
  await modeButton(page, "Chat").click();
  await expectCurrentRow(outline);

  // The notification from a hidden tab leads back to the completed chat.
  await hidden(page, true);
  await composer(page).fill("Continue this turn while I open another Session");
  await composer(page).press("Enter");
  await modeButton(page, "Code").click();
  await expectCurrentRow(sessionRow(navigation, codeId));
  await expect
    .poll(() => page.evaluate(() => window.__attentionProbe.notices.length))
    .toBe(1);
  // Chat rows are listed only in Chat, so this is Chat with its chat open.
  await page.evaluate(() => window.__attentionProbe.click(0));
  await hidden(page, false);
  await expectCurrentRow(outline);

  // The server's word decides the mode after a reload and a reconnect, and
  // every new socket asks for Chat's features again.
  await page.reload();
  await expect(composer(page)).toBeEnabled();
  const sockets = frames.features.length;
  await disconnect(request);
  await expect.poll(() => frames.features.length).toBeGreaterThan(sockets);
  await expect(composer(page)).toBeEnabled();
  await expectCurrentRow(outline);
  for (const features of frames.features)
    expect(features).toEqual(expect.arrayContaining(CHAT_FEATURES));

  // Switching only navigates: no permission or profile change went out.
  expect(frames.sent.filter((frame) => frame.method?.endsWith("/set"))).toEqual(
    [],
  );

  // A phone opening the same link lands in Chat too, and switches from its
  // drawer, which stays open so the other list is one tap away.
  expect(page.url()).toContain("?s=");
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await turnFlagOn(phone);
  await openLink(phone, page.url(), TOKEN);
  await phone.getByRole("button", { name: "Open sessions" }).tap();
  await expectMode(phone, "Chat");
  await modeButton(phone, "Code").tap();
  await modeButton(phone, "Chat").tap();
  await chatRow(phone, "Weekly notes draft").tap();
  await expect(modeSwitch(phone)).toBeHidden();
  await phone.getByRole("button", { name: "Open sessions" }).tap();
  await expectCurrentRow(chatRow(phone, "Weekly notes draft"));
  await phone.close();
});

// T-0668 (T-0622 F-01): a reload in Chat forgot Code's Session, so switching
// back landed on the Code home although the server still listed it.
test("each mode reopens its own last Session after a reload, a reconnect and in another tab, and never one that is gone", async ({
  page,
  request,
}) => {
  await turnFlagOn(page);
  const frames = observeFrames(page);
  await startSession(page, runFolder("two-modes-restore"), TOKEN);
  const navigation = productNavigation(page);
  const codeRow = await selectedSessionId(navigation);
  await modeButton(page, "Chat").click();
  await page.getByText("More office templates", { exact: true }).click();
  await page
    .getByRole("button", { name: "Preview: Check what a policy covers" })
    .click();
  expect(frames.calls("session/chat/create")).toHaveLength(0);
  await page.getByRole("button", { name: "Use template" }).click();
  await expect(composer(page)).toHaveValue(/^Using only \[policy documents/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(composer(page)).toHaveValue("");
  const chatRowId = await selectedSessionId(navigation);
  const chatId = frames.calls("session/chat/create")[0]!.params!.session_id;
  await composer(page).fill("An unsent chat draft");

  await page.reload();
  await expect(composer(page)).toBeEnabled();
  await modeButton(page, "Code").click();
  await expectCurrentRow(sessionRow(navigation, codeRow));
  await expect(navigation.locator("[data-session-id]")).toHaveCount(1);
  const sockets = frames.features.length;
  await disconnect(request);
  // N79: the composer stays usable while reconnecting, so wait for the session.
  await expect.poll(() => frames.features.length).toBeGreaterThan(sockets);
  await expect(
    page.getByText(/^(Reconnecting to Octos|Restoring session state)$/),
  ).toHaveCount(0);
  await modeButton(page, "Chat").click();
  await expectCurrentRow(sessionRow(navigation, chatRowId));
  await expect(composer(page)).toHaveValue("An unsent chat draft");
  await modeButton(page, "Code").click();
  await expect(composer(page)).toHaveValue("");
  await expectCurrentRow(sessionRow(navigation, codeRow));
  // Switching only navigated: one chat made, nothing sent, and the one SET
  // is its read-only default.
  expect(frames.calls("session/chat/create")).toHaveLength(1);
  expect(frames.calls("turn/start")).toEqual([]);
  expect(
    frames.sent
      .filter((frame) => frame.method?.endsWith("/set"))
      .map((frame) => frame.params?.session_id),
  ).toEqual([chatId]);

  // Another tab keeps its own selections, and deletes this tab's chat.
  const tab = await page.context().newPage();
  const tabFrames = observeFrames(tab);
  await turnFlagOn(tab);
  await openLink(tab, page.url(), TOKEN);
  await modeButton(tab, "Chat").click();
  await expect(
    tab.getByRole("heading", { name: "Chat", level: 1 }),
  ).toBeVisible();
  const tabNavigation = productNavigation(tab);
  await sessionRow(tabNavigation, chatRowId).hover();
  await sessionRow(tabNavigation, chatRowId)
    .getByRole("button", { name: /^More actions for/ })
    .click();
  await tab.getByRole("menuitem", { name: /^Delete/ }).click();
  await tab.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(sessionRow(tabNavigation, chatRowId)).toHaveCount(0);
  const deleteIdx = tabFrames.sent.findIndex(
    (frame) =>
      frame.method === "session/delete" && frame.params?.session_id === chatId,
  );
  expect(deleteIdx).toBeGreaterThanOrEqual(0);
  expect(
    tabFrames.sent
      .slice(deleteIdx + 1)
      .filter((frame) => frame.params?.session_id === chatId)
      .map((frame) => frame.method),
  ).toEqual([]);
  await tab.close();

  // Gone on the server: this tab opens nothing and says so.
  const opens = frames.calls("session/open").length;
  await modeButton(page, "Chat").click();
  await expect(
    page.getByText(
      "The chat last open here is no longer available, so nothing was opened. Choose one from the list.",
    ),
  ).toBeVisible();
  await expect(sessionRow(navigation, chatRowId)).toHaveCount(0);
  expect(
    frames
      .calls("session/open")
      .slice(opens)
      .filter((frame) => frame.params?.session_id === chatId),
  ).toEqual([]);
});

test("Chat opens only when the page asked for both features and the server gave them", async ({
  browser,
  page,
}) => {
  const frames = observeFrames(page);
  // Flag off: the sidebar and request are unchanged, even where Chat exists.
  await startSession(page, runFolder("two-modes-off"), TOKEN);
  await expect(modeSwitch(page)).toHaveCount(0);
  const [plain] = frames.features;
  for (const feature of CHAT_FEATURES) expect(plain).not.toContain(feature);
  const open = frames.calls("session/open")[0]!;
  await frames.settled(open);
  expect(frames.replyTo(open)?.result).not.toHaveProperty("opened.work_mode");

  // Flag on: the same request plus both features, and the answer enables Chat.
  await page.evaluate((key) => localStorage.setItem(key, "on"), FLAG);
  await page.reload();
  await expect(composer(page)).toBeEnabled();
  expect(frames.features.at(-1)).toEqual([...plain!, ...CHAT_FEATURES]);
  await expect(modeButton(page, "Chat")).not.toHaveAttribute("aria-disabled");

  // An older server, and one with work modes but no folder per chat (T-A
  // only): Chat stays off and says why.
  for (const token of [FIXTURE_TOKEN, "two-modes-partial-e2e-token"]) {
    const older = await browser.newPage();
    await turnFlagOn(older);
    await startSession(older, runFolder(`two-modes-${token}`), token);
    const chat = modeButton(older, "Chat");
    await expect(chat).toHaveAttribute("aria-disabled", "true");
    await expect(chat).toHaveAccessibleDescription(
      "Chat needs a server that gives every chat its own folder. This server does not yet.",
    );
    await chat.focus();
    await older.keyboard.press("Enter");
    await expectMode(older, "Code");
    await older.close();
  }
});

test("a new chat is read-only with no network, drafts in the conversation and keeps its steps folded", async ({
  page,
}) => {
  await turnFlagOn(page);
  const frames = observeFrames(page);
  await newChat(page);
  // The server confirmed read-only with no network for this chat's own id.
  const chatId = frames.calls("session/chat/create")[0]!.params!.session_id;
  expect(frames.calls("permission/profile/set").at(-1)?.params).toEqual({
    session_id: chatId,
    update: { mode: "read_only", network: "deny" },
  });
  await expect(
    page.getByRole("button", {
      name: "Permission: Read only · Network blocked",
    }),
  ).toBeDisabled();
  // No folder anywhere, and only templates that draft in the chat.
  await expect(page.getByRole("button", { name: /^Folder / })).toHaveCount(0);
  await expect(page.getByText("/srv/chats/")).toHaveCount(0);
  await expect(page.locator("[data-access=draft]:visible")).toHaveCount(4);
  expect(await axeViolations(page, "main", WCAG_AA)).toEqual([]);
  await page
    .getByRole("button", { name: /^Preview:/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Use template" }).click();
  await expect(composer(page)).toHaveValue(/Reply only here in the chat/);
  await expect(composer(page)).not.toHaveValue(/save it/);

  // A long answer streams in; its step folds into Activity even mid-turn.
  await composer(page).fill("Chat draft fixture");
  await composer(page).press("Enter");
  const activity = page.locator("details[data-step-group]");
  await expect(stopButton(page)).toBeVisible();
  await expect(activity).not.toHaveAttribute("open", "");
  await expect(page.getByRole("heading", { name: "Next week" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Open tickets" })).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Turn summary" })
      .locator("details")
      .first(),
  ).not.toHaveAttribute("open", "");
  await activity.getByText("Activity").click();
  await expect(activity.getByText("Read file notes.md")).toBeVisible();

  // The panel holds only what the chat produced.
  await page.getByRole("button", { name: "Outputs", exact: true }).click();
  await expect(page.getByRole("tab")).toHaveText([/Outputs/]);
  expect(await axeViolations(page, "main", WCAG_AA)).toEqual([]);

  // Read-only is the server's: a write fails there, and says so.
  await composer(page).fill("Fail a write fixture");
  await composer(page).press("Enter");
  await expect(activity).toHaveCount(1);
  await expect(
    page.getByText(/write_file is not permitted by read-only/),
  ).toBeVisible();
  // Chat never offers the Code action that also replays the turn.
  await expect(stopButton(page)).toHaveCount(0);
  await expect(page.getByText("Switch to write and continue")).toHaveCount(0);

  // A reload brings the same chat back, answer and all.
  await page.reload();
  await expect(composer(page)).toBeEnabled();
  await expect(page.getByRole("heading", { name: "Next week" })).toBeVisible();
  await expect(activity.getByText("Read file notes.md")).toBeVisible();
  await expectMode(page, "Chat");
});

test("a chat sends nothing until the server confirms read-only, in either language", async ({
  page,
}) => {
  await turnFlagOn(page);
  let refuse = true;
  await interceptRequests(page, (request, socket) => {
    if (request.method !== "permission/profile/set" || !refuse) return;
    refuse = false;
    sendError(socket, request.id, { code: -32603, message: "Locked" });
    return true;
  });
  const starts = observeFrames(page);
  await newChat(page);
  await expect(page.getByRole("alert")).toContainText(
    "The server hasn't confirmed that this chat is read-only with no network",
  );
  await composer(page).fill("Chat draft fixture");
  await composer(page).press("Enter");
  expect(starts.calls("turn/start")).toEqual([]);

  // The same chat in Chinese after a reload, still blocked, then confirmed.
  await page.evaluate(() =>
    localStorage.setItem(
      "octoscode.web.display.v1",
      JSON.stringify({
        version: 1,
        theme: "terminal",
        language: "zh",
        vimMode: false,
      }),
    ),
  );
  await page.reload();
  await expect(page.getByRole("alert")).toContainText(
    "服务器还没确认这个对话是只读、禁止联网",
  );
  await expect(page.locator("[data-access=draft]:visible")).toHaveCount(4);
  await page.getByRole("button", { name: "重试权限默认值" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /只读 · 禁止联网/ }),
  ).toBeVisible();
});

test("a denied Chat write offers file outputs and saves only on the user's next request", async ({
  page,
  request,
}) => {
  await turnFlagOn(page);
  const frames = observeFrames(page);
  await newChat(page);
  const chatId = frames.calls("session/chat/create")[0]!.params!.session_id;
  const sets = () =>
    frames.calls("permission/profile/set").map((f) => f.params);
  const reads = () => frames.calls("permission/profile/list").length;
  const set = (mode: string) => ({
    session_id: chatId,
    update: { mode, network: "deny" },
  });
  const editor = composer(page);
  const send = async (prompt: string) => {
    await editor.fill(prompt);
    await editor.press("Enter");
  };
  const allowButton = { name: "Allow file outputs", exact: true };
  const allow = page.getByRole("log").getByRole("button", allowButton);
  await expect.poll(sets).toEqual([set("read_only")]);
  await expect(page.getByRole("button", allowButton).first()).toBeVisible();
  await send("Write to a full disk fixture");
  await expect(page.getByText("No space left on device")).toBeVisible();
  await expect(allow).toHaveCount(0);
  await send("Fail a write fixture");
  await expect(allow).toBeEnabled();
  const followUp = "Chat draft fixture as a file";
  await editor.fill(followUp);
  await allow.focus();
  await expect(allow).toBeFocused();
  let readsBefore = reads();
  await page.keyboard.press("Enter");
  await expect(page.getByText("File outputs on").first()).toBeVisible();
  await expect.poll(reads).toBeGreaterThan(readsBefore);
  await expect(allow).toHaveCount(0);
  expect(frames.calls("turn/start")).toHaveLength(2);
  await expect(editor).toHaveValue(followUp);
  await editor.press("Enter");
  await page.getByRole("button", { name: "Outputs", exact: true }).click();
  await page.getByRole("button", { name: "report.md New" }).click();
  await expect(
    page.getByText("Saved into this chat's own folder."),
  ).toBeVisible();
  expect(await axeViolations(page, "main", WCAG_AA)).toEqual([]);
  expect(sets()).toEqual([set("read_only"), set("workspace_write")]);
  readsBefore = reads();
  await page
    .getByRole("button", { name: "Turn off file outputs" })
    .first()
    .click();
  await expect(page.getByRole("button", allowButton).first()).toBeVisible();
  await expect(allow).toHaveCount(0);
  await expect.poll(reads).toBeGreaterThan(readsBefore);
  const sockets = frames.features.length;
  await disconnect(request);
  await expect.poll(() => frames.features.length).toBeGreaterThan(sockets);
  await expect(editor).toBeEnabled();
  expect(sets()).toEqual([
    set("read_only"),
    set("workspace_write"),
    set("read_only"),
  ]);
});

test("a failed set is reported, never retried, and re-read restores the server truth", async ({
  page,
}) => {
  await turnFlagOn(page);
  let failOnce = true;
  const updates: unknown[] = [];
  let permissionReads = 0;
  // Count at the transport route (page-side WS listeners miss rerouted frames).
  await interceptRequests(page, (request, socket) => {
    if (request.method === "permission/profile/list") permissionReads += 1;
    if (request.method === "permission/profile/set")
      updates.push(request.params?.update);
    if (
      request.method === "permission/profile/set" &&
      request.params?.update?.mode === "workspace_write"
    ) {
      if (failOnce) {
        failOnce = false;
        sendError(socket, request.id, {
          code: -32603,
          message: "set incomplete",
        });
        return true;
      }
    }
  });
  await newChat(page);
  const allow = page
    .getByRole("button", { name: "Allow file outputs" })
    .first();
  await allow.click();
  await expect(page.getByRole("alert")).toContainText("set incomplete");
  // The failure was reported once; the page sent exactly one write, no retry.
  const RO = { mode: "read_only", network: "deny" };
  const RW = { mode: "workspace_write", network: "deny" };
  expect(updates).toEqual([RO, RW]);
  // Re-read must really ask the server again and clear the failure: before
  // the click the button state was already off, so the alert clearing and a
  // NEW permission read are the observable proof.
  const readsBefore = permissionReads;
  await page
    .getByRole("button", { name: "Re-read the server's permission" })
    .click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(permissionReads).toBeGreaterThan(readsBefore);
  expect(updates).toEqual([RO, RW]);
  // A second, explicit Allow is its own operation: one more SET, and it lands.
  await allow.click();
  await expect(page.getByText("File outputs on").first()).toBeVisible();
  expect(updates).toEqual([RO, RW, RW]);
});

// T-0666 (audit T-0623 P1): Core can already write once it applied Allow, so
// the page starts nothing until the receipt is verified and read back.
test("nothing starts while a chat's permission change is unconfirmed, from Enter or Send", async ({
  page,
}) => {
  await turnFlagOn(page);
  const receipt = await holdPermissionReceipt(page);
  await newChat(page);
  const allow = page
    .getByRole("button", { name: "Allow file outputs" })
    .first();
  const revoke = page
    .getByRole("button", { name: "Turn off file outputs" })
    .first();
  const tryToSend = async (text: string) => {
    await composer(page).fill(text);
    await composer(page).press("Enter");
    await expect(composer(page)).toHaveValue(text);
    await page.getByRole("button", { name: "Send prompt" }).click();
    await expect(composer(page)).toHaveValue(text);
  };

  receipt.arm();
  await allow.click();
  await expect.poll(receipt.isHeld).toBe(true);
  await tryToSend("Chat draft fixture as a file");
  await expect(
    page.getByText(
      "Changing the permission. Sending waits until the server confirms it.",
    ),
  ).toBeVisible();
  receipt.release();
  await expect(revoke).toBeEnabled();
  expect(receipt.starts()).toBe(0);
  await composer(page).press("Enter");
  await expect(page.locator(".entry-user")).toHaveCount(1);
  await expect(stopButton(page)).toHaveCount(0);

  // A revoke the server does not confirm stays closed, is never sent again,
  // and only a re-read of the server's own value opens the chat.
  receipt.arm();
  await revoke.click();
  await expect.poll(receipt.isHeld).toBe(true);
  await tryToSend("Still allowed to write?");
  receipt.release((result) => {
    result.applied = false;
  });
  await expect(permissionNotice(page, unconfirmedPermission)).toBeVisible();
  await expect(allow.or(revoke)).toHaveCount(0);
  await tryToSend("Still allowed to write?");
  expect(receipt.starts()).toBe(1);
  await page
    .getByRole("button", { name: "Re-read the server's permission" })
    .click();
  await expect(allow).toBeVisible();
  await composer(page).press("Enter");
  await expect.poll(receipt.starts).toBe(2);
  expect(receipt.updates).toEqual([
    { mode: "workspace_write", network: "deny" },
    { mode: "read_only", network: "deny" },
  ]);
});

test("another tab waits for a chat's permission change, and a late receipt opens no other chat", async ({
  page,
}) => {
  await turnFlagOn(page);
  const receipt = await holdPermissionReceipt(page);
  await newChat(page);
  const chat = await openSessionId(page);
  const row = await selectedSessionId(productNavigation(page));
  const tab = await page.context().newPage();
  await turnFlagOn(tab);
  const other = await holdPermissionReceipt(tab);
  await openLink(tab, page.url(), TOKEN);
  await tab.getByRole("button", { name: "Take over here" }).click();

  // This tab's Allow is outstanding: the other tab holds the same chat.
  receipt.arm();
  await page
    .getByRole("button", { name: "Allow file outputs" })
    .first()
    .click();
  await expect.poll(receipt.isHeld).toBe(true);
  await expect(
    permissionNotice(tab, "Another tab is changing this chat's permission."),
  ).toBeVisible();
  await composer(tab).fill("Chat draft fixture as a file");
  await composer(tab).press("Enter");
  receipt.release();
  // Confirmed here, so it re-reads by itself and sends.
  await expect(tab.getByText("File outputs on").first()).toBeVisible();
  expect(other.starts()).toBe(0);
  await composer(tab).press("Enter");
  await expect.poll(other.starts).toBe(1);
  await expect(tab.locator(".entry-user")).toHaveCount(1);
  await expect(stopButton(tab)).toHaveCount(0);

  // A revoke answered after this tab moved to a new chat leaves that chat
  // alone and the first one unconfirmed in both tabs.
  receipt.arm();
  await page
    .getByRole("button", { name: "Turn off file outputs" })
    .first()
    .click();
  await expect.poll(receipt.isHeld).toBe(true);
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect.poll(() => openSessionId(page)).not.toBe(chat);
  await composer(page).fill("A new chat sends at once");
  await composer(page).press("Enter");
  await expect.poll(receipt.starts).toBe(1);
  receipt.release();
  await expect(
    page.getByRole("button", { name: "Allow file outputs" }).first(),
  ).toBeVisible();
  await expect(permissionNotice(tab, unconfirmedPermission)).toBeVisible();
  await selectSession(productNavigation(page), row);
  await expect(permissionNotice(page, unconfirmedPermission)).toBeVisible();
  await page
    .getByRole("button", { name: "Re-read the server's permission" })
    .click();
  await expect(
    page.getByRole("button", { name: "Allow file outputs" }).first(),
  ).toBeVisible();
  expect(receipt.updates).toHaveLength(2);
});

test("a chat keeps inline drafts only where the server cannot change permissions", async ({
  page,
}) => {
  await page.routeWebSocket("**/api/ui-protocol/ws**", (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((message) => server.send(message));
    server.onMessage((message) => {
      const frame = JSON.parse(String(message));
      for (const capabilities of [
        frame.result?.capabilities,
        frame.result?.opened?.capabilities,
      ]) {
        if (!capabilities?.supported_methods) continue;
        capabilities.supported_methods = capabilities.supported_methods.filter(
          (method: string) => !method.startsWith("permission/profile/"),
        );
      }
      socket.send(JSON.stringify(frame));
    });
  });
  await turnFlagOn(page);
  await newChat(page);
  // No file-write promise anywhere: the control simply does not exist.
  await expect(
    page.getByRole("button", { name: "Allow file outputs" }),
  ).toHaveCount(0);
  await expect(composer(page)).toBeEnabled();
});

test("two chats keep their own file-outputs state and files apart", async ({
  browser,
  page,
}) => {
  await turnFlagOn(page);
  const frames = observeFrames(page);
  await startSession(page, runFolder("two-modes-isolate"), TOKEN);
  await modeButton(page, "Chat").click();

  // Weekly notes draft: its server permission is write → on.
  await chatRow(page, "Weekly notes draft").click();
  await expect(page.getByText("File outputs on").first()).toBeVisible();
  await page
    .getByRole("button", { name: "Turn off file outputs" })
    .first()
    .click();
  const notesId = frames.calls("session/open").at(-1)?.params?.session_id;
  expect(frames.calls("permission/profile/set").at(-1)?.params).toEqual({
    session_id: notesId,
    update: { mode: "read_only", network: "deny" },
  });
  await expect(
    page.getByRole("button", { name: "Allow file outputs" }).first(),
  ).toBeVisible();

  // Talk outline: untouched — its own server permission still says write.
  await chatRow(page, "Talk outline").click();
  await expect(page.getByText("File outputs on").first()).toBeVisible();

  // F-04: finger-sized on a phone's own primary session (coarse-pointer).
  const phone = await (
    await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
  ).newPage();
  await turnFlagOn(phone);
  await startSession(phone, runFolder("two-modes-isolate"), TOKEN);
  await phone.getByRole("button", { name: "Open sessions" }).tap();
  await modeButton(phone, "Chat").tap();
  await chatRow(phone, "Weekly notes draft").tap();
  expect(
    (
      await phone
        .getByRole("button", { name: "Allow file outputs" })
        .first()
        .boundingBox()
    )?.height ?? 0,
  ).toBeGreaterThanOrEqual(44);
});
