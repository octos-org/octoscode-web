import { expect, test, type Page } from "@playwright/test";
import { holdTerminals, releaseTerminal } from "./fixture-controls";
import { connectAndStartWorkspace, FIXTURE_ORIGIN } from "./fixture-session";
import {
  composer,
  newSessionIn,
  productNavigation,
  selectedSessionId,
  selectSession,
  sessionRow,
  stopButton,
} from "./sessions";
import { observeFrames } from "./turn-observers";

const COMPLETION_TEXT = "Completed with pnpm check and all tests passing.";

test.afterEach(async ({ request }) => {
  await request.post(FIXTURE_ORIGIN + "/__test__/history/reset");
  await request.post(FIXTURE_ORIGIN + "/__test__/gather/reset");
  await request.post(FIXTURE_ORIGIN + "/__test__/terminal/reset");
});

async function sendSlashCommand(page: Page, command: string): Promise<void> {
  await composer(page).fill(command);
  await page.getByRole("button", { name: "Send prompt" }).click();
}

/**
 * Product invariant: an unknown or unimplemented
 * command fails closed — it is never sent to the model as ordinary text and
 * never reaches turn/start.
 */
test("fails closed for an unknown command and sends no model input", async ({
  page,
}) => {
  const cwd = "/srv/work/unknown-command";
  const wire = observeFrames(page);
  await connectAndStartWorkspace(page, cwd);

  await sendSlashCommand(page, "/definitely-not-a-real-command");
  await expect(
    page.getByText("/definitely-not-a-real-command is unavailable"),
  ).toBeVisible();
  await expect(page.getByText("Nothing was sent to the model.")).toBeVisible();
  await expect(composer(page)).toHaveValue("");
  expect(wire.calls("turn/start")).toHaveLength(0);
});

test("Escape after Ctrl+K clears the forced palette: an unknown command fails closed instead of opening /review", async ({
  page,
}) => {
  const cwd = "/srv/work/palette-forced-reset";
  const wire = observeFrames(page);
  await connectAndStartWorkspace(page, cwd);
  const input = composer(page);
  const palette = page.getByRole("listbox", { name: "Commands" });

  // Open the ALL-commands palette with Ctrl+K and dismiss it with Escape.
  await input.focus();
  await page.keyboard.press("Control+k");
  await expect(palette).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();

  // T-0749 F-01: the typed unknown command must fail closed — not re-select
  // the stale forced list's first entry (/review), not clear the input via a
  // review confirmation card.
  await input.fill("/n13_unknown_749");
  await input.press("Enter");
  await expect(page.getByText("/n13_unknown_749 is unavailable")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(wire.calls("turn/start")).toHaveLength(0);
  expect(wire.calls("review/start")).toHaveLength(0);

  // The palette still works after the reset: Ctrl+K reopens, Escape closes,
  // and an ordinary prompt sends.
  await page.keyboard.press("Control+k");
  await expect(palette).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  await sendSlashCommand(page, "say exactly OK");
  await expect.poll(() => wire.calls("turn/start").length).toBe(1);
});

test("queues a held gather synthesis only on busy A while B is selected and keeps blackboard refresh read-only", async ({
  page,
  request,
}) => {
  const wire = observeFrames(page);
  const cwd = "/srv/work/gather-exact-owner";
  await connectAndStartWorkspace(page, cwd);
  const sidebar = productNavigation(page);
  const sourceOpen = wire.calls("session/open")[0]!;
  const sessionId = String(sourceOpen.params!.session_id);
  const a = sessionRow(sidebar, await selectedSessionId(sidebar));
  const brief = "Gather this exact peer receipt";
  await sendSlashCommand(page, "/peer");
  const peers = page.getByRole("dialog", {
    name: "Session peers",
    exact: true,
  });
  await peers.getByLabel("Peer brief", { exact: true }).fill(brief);
  await peers.getByRole("button", { name: "Start peers", exact: true }).click();
  await expect.poll(() => wire.calls("turn/start").length).toBe(1);
  const staged = wire.events("peer/staged")[0]!.params!;
  const slug = String(staged.slug);
  const peerId =
    String(staged.profile_id) + ":local:tui#" + String(staged.topic);
  const terminals = () =>
    wire
      .events("projection/envelope")
      .filter((frame) => frame.params?.payload?.type === "turn_terminal");
  await expect
    .poll(() =>
      terminals().some((frame) => frame.params!.session_id === peerId),
    )
    .toBe(true);
  await peers.getByRole("button", { name: "Close peers", exact: true }).click();
  await expect(a).toHaveAttribute("aria-current", "page");
  await holdTerminals(request);
  const activePrompt = "Keep A active while its gather result is in flight";
  await composer(page).fill(activePrompt);
  await page.getByRole("button", { name: "Send prompt", exact: true }).click();
  await expect(stopButton(page)).toBeVisible();
  expect(
    (
      await request.post(
        FIXTURE_ORIGIN +
          "/__test__/gather/hold-next?session_id=" +
          encodeURIComponent(sessionId),
      )
    ).status(),
  ).toBe(204);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await composer(page).fill("/gather " + slug);
    await page
      .getByRole("button", { name: "Queue prompt", exact: true })
      .click();
  }
  await expect
    .poll(
      async () =>
        (
          await (
            await request.get(FIXTURE_ORIGIN + "/__test__/gather/state")
          ).json()
        ).held,
    )
    .toEqual([sessionId]);
  expect(wire.calls("peer/gather")).toHaveLength(1);
  expect(wire.calls("peer/gather")[0]!.params).toEqual({
    session_id: sessionId,
    profile_id: sourceOpen.params!.profile_id,
    slugs: [slug],
  });
  const bKey = await newSessionIn(sidebar, "gather-exact-owner");
  // Two Session rows; the peer lives in the dock, not in the Session list.
  await expect(
    sidebar.locator('[role="treeitem"][data-session-id]'),
  ).toHaveCount(2);
  await expect(sidebar.locator(`button[data-peer-slug="${slug}"]`)).toHaveCount(
    1,
  );
  await expect(a).not.toHaveAttribute("aria-current", "page");
  const b = sessionRow(sidebar, bKey);
  expect(
    (
      await request.post(
        FIXTURE_ORIGIN +
          "/__test__/gather/release?session_id=" +
          encodeURIComponent(sessionId),
      )
    ).status(),
  ).toBe(204);
  await a.click();
  await expect(page.getByText("1 queued", { exact: true })).toBeVisible();
  expect(wire.calls("turn/start")).toHaveLength(2);
  await selectSession(sidebar, bKey);
  await expect(
    page
      .getByRole("log", { name: "Conversation timeline", exact: true })
      .getByText(/Peer results gathered|Keep A active/),
  ).toHaveCount(0);
  await releaseTerminal(request, sessionId);
  await expect.poll(() => wire.calls("turn/start").length).toBe(3);
  const synthesis = wire.calls("turn/start")[2]!;
  const expected =
    "Peer results gathered from the blackboard:\n\n## peer " +
    slug +
    " (done)\nBrief: " +
    brief +
    "\n\nFixture peer completed";
  expect(synthesis.params).toMatchObject({
    session_id: sessionId,
    input: [{ kind: "text", text: expected }],
  });
  expect(synthesis.params!.turn_id).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
  await expect
    .poll(
      () =>
        terminals().filter((frame) => frame.params!.session_id === sessionId)
          .length,
    )
    .toBe(2);
  await expect(b).toHaveAttribute("aria-current", "page");
  await expect(
    page
      .getByRole("log", { name: "Conversation timeline", exact: true })
      .getByText(/Peer results gathered|Keep A active/),
  ).toHaveCount(0);
  await a.click();
  await expect(page.getByText(expected, { exact: true })).toHaveCount(1);
  await expect(page.getByText(COMPLETION_TEXT)).toHaveCount(2);
  await sendSlashCommand(page, "/peer");
  await peers
    .getByRole("button", { name: "Refresh blackboard", exact: true })
    .click();
  await expect.poll(() => wire.calls("peer/gather").length).toBe(2);
  await expect
    .poll(() => wire.replyTo(wire.calls("peer/gather")[1]!)?.result)
    .toBeTruthy();
  expect(wire.calls("turn/start")).toHaveLength(3);
  expect(wire.calls("turn/interrupt")).toHaveLength(0);
});

/** T-0755: /context names Core's lifecycle values instead of echoing them. */
async function openContext(page: Page, name: string) {
  const box = page.locator(".composer textarea");
  await box.fill("/context");
  await box.press("Enter");
  const dialog = page.getByRole("dialog", { name, exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("context dialog keeps an unknown lifecycle value but marks it unknown", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, "/srv/work/context-compaction-unknown");
  const dialog = await openContext(page, "Session context");
  await expect(dialog.getByRole("status")).toHaveText(
    "Last compaction: unknown status (deferred) · 767,323 → 388,832 tokens",
  );
  await expect(dialog.getByText("Unknown state (replaying)")).toBeVisible();
});

test("context dialog shows compaction status and the unreported mode in English and Chinese", async ({
  page,
}) => {
  await connectAndStartWorkspace(page, "/srv/work/context-compaction");
  let dialog = await openContext(page, "Session context");
  await expect(dialog.getByRole("status")).toHaveText(
    "Last compaction: applied · 767,323 → 388,832 tokens",
  );
  await expect(dialog.getByText("Exact", { exact: true })).toBeVisible();
  const mode = dialog.getByRole("combobox", { name: "Compaction mode" });
  await expect(mode).toHaveValue("");
  await expect(mode.locator("option:checked")).toHaveText(
    "Server default (not reported)",
  );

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
  dialog = await openContext(page, "会话上下文");
  await expect(dialog.getByRole("status")).toHaveText(
    /^上次压缩：\s*已生效 · 767,323 → 388,832 token$/,
  );
  await expect(dialog.getByText("精确", { exact: true })).toBeVisible();
  await expect(
    dialog
      .getByRole("combobox", { name: "压缩模式" })
      .locator("option:checked"),
  ).toHaveText("服务器默认（未报告）");
  await expect(dialog).not.toContainText("installed");
});
