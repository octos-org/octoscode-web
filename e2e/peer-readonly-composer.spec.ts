import { preparePeers, stagedSlugs } from "./peer-dialog";
import {
  postFixture,
  holdTerminals,
  releaseTerminal,
  terminalHeld,
} from "./fixture-controls";
import { expect, test, type Page } from "@playwright/test";
import { connectAndStartWorkspace } from "./fixture-session.ts";
import { productNavigation, sessionRow } from "./sessions";
import { observeFrames } from "./turn-observers";

// All navigation in this case is by keyboard, including while the dock is aria-hidden.
const composer = (page: Page) => page.locator(".composer textarea");
const hint = (page: Page) =>
  page.locator('[role="status"][class*="peerReadonly"]');
const sessionRows = (page: Page) =>
  productNavigation(page).locator('[role="treeitem"][data-session-id]');

test.afterEach(async ({ request }) => {
  await postFixture(request, "terminal/reset");
  await postFixture(request, "peers/reset");
});

test("focused peer shows the read-only composer and Esc never leaks", async ({
  page,
  request,
}) => {
  const w = observeFrames(page);
  await connectAndStartWorkspace(page, "/srv/work/peer-readonly-composer");
  const masterId = String(w.calls("session/open")[0]!.params!.session_id!);
  const masterTitle = await sessionRows(page)
    .first()
    .getAttribute("data-session-id");

  // Stage ONE native peer from the master through the /peer dialog
  // (mock `peer/prepare` -> `peer/staged`; :512-553).
  await composer(page).fill("/peer");
  await page
    .getByRole("button", { name: "Send prompt", exact: true })
    .press("Enter");
  const peers = await preparePeers(page, "Read-only composer parity", 1);
  await holdTerminals(request);
  await peers.start.press("Enter");
  await expect.poll(() => stagedSlugs(w).length).toBe(1);
  await peers.close.press("Enter");
  await expect(peers.dialog).toHaveCount(0);

  const staged = w.events("peer/staged")[0]!.params!;
  const slug = String(staged.slug);
  const peerId = `${String(staged.profile_id)}:local:tui#${String(staged.topic)}`;
  // A peer is not an ordinary Session row. The dock exposes its real slug and
  // opens the exact retained peer record instead of adding a second list entry.
  await expect(sessionRows(page)).toHaveCount(1);
  await expect(sessionRows(page).filter({ hasText: slug })).toHaveCount(0);
  const peerRow = page.locator(`button[data-peer-slug="${slug}"]`);
  await expect(peerRow).toContainText(slug);
  // Activated without moving focus (as assistive tech can), so the composer
  // still holds focus when it turns read-only.
  await composer(page).focus();
  await peerRow.dispatchEvent("click");

  // The peer surface replaces the editable textarea with one aligned status,
  // and focus lands on it instead of dropping to the page (a11y review 0800 §1).
  await expect(composer(page)).toHaveCount(0);
  await expect(hint(page)).toBeVisible();
  await expect(hint(page)).toBeFocused();
  await expect(hint(page)).toContainText("read-only");
  await expect(hint(page)).toContainText(slug);
  await expect(
    page.getByRole("button", { name: "Send prompt", exact: true }),
  ).toHaveCount(0);

  // 4a. Peer surface is interrupt-inert: Esc sends NO turn/interrupt
  //     (a11y review 0800 §1 — the disabled composer's Esc path never fires;
  //      interrupt authority stays master-side, TUI app/render.rs:1699-1708).
  //     The peer's kickoff turn is held at the server, so a leaked Esc would
  //     have a live turn to interrupt.
  await terminalHeld(request, peerId);
  await page.keyboard.press("Escape");
  expect(w.calls("turn/interrupt")).toHaveLength(0);

  // 5. The status action returns to the actual owner master and restores input.
  const master = sessionRow(productNavigation(page), masterTitle!);
  await hint(page)
    .getByRole("button", { name: "Return to master", exact: true })
    .click();
  await expect(master).toHaveAttribute("aria-current", "page");
  await expect(composer(page)).toBeEnabled();
  await expect(composer(page)).toBeFocused();
  await expect(hint(page)).toHaveCount(0);

  // 4b. Esc DOES reach the interrupt path when a turn is live and the master
  //     authority surface holds focus (the path is intact, not global-struck).
  await holdTerminals(request);
  await composer(page).fill("Live master turn for Esc");
  await page
    .getByRole("button", { name: "Send prompt", exact: true })
    .press("Enter");
  await terminalHeld(request, masterId);
  await composer(page).focus();
  await page.keyboard.press("Escape");
  await expect.poll(() => w.calls("turn/interrupt").length).toBe(1);
  expect(w.calls("turn/interrupt")[0]!.params).toMatchObject({
    session_id: masterId,
  });
  await releaseTerminal(request, masterId);
});
