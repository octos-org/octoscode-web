import { preparePeers, stagedSlugs } from "./peer-dialog";
import { postFixture, scopeSessionList } from "./fixture-controls";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { connectAndStartWorkspace, runFolder } from "./fixture-session.ts";
import {
  newSessionIn,
  productNavigation,
  selectSession,
  selectedSessionId,
  sendPrompt,
} from "./sessions";
import { observeFrames } from "./turn-observers";

// The mock replays peer/staged; count distinct slugs when waiting for the dock.
const PEER_COUNT = 2;
const PEER_BRIEF = "Peer activity and restore triage";

const peerDock = (page: Page): Locator =>
  productNavigation(page).locator('section[role="region"][aria-label="Peers"]');
const dockRow = (page: Page, slug: string): Locator =>
  peerDock(page).locator(`button[data-peer-slug="${slug}"]`);
/** The row's activity lives on the aria-hidden glyph span (PeerDock.tsx:252). */
const expectActivity = (page: Page, slug: string, state: string) =>
  expect(dockRow(page, slug).locator("[data-activity]")).toHaveAttribute(
    "data-activity",
    state,
  );

/** Stage `PEER_COUNT` peers through the REAL `/peer` dialog and await the rows. */
async function stagePeers(
  page: Page,
  frames: ReturnType<typeof observeFrames>,
): Promise<[string, string]> {
  await sendPrompt(page, "/peer");
  const peers = await preparePeers(page, PEER_BRIEF, PEER_COUNT);
  await peers.start.click();
  await peers.close.click();
  await expect(peers.dialog).toBeHidden();
  await expect.poll(() => stagedSlugs(frames).length).toBe(PEER_COUNT);
  const slugs = stagedSlugs(frames);
  for (const slug of slugs) await expect(dockRow(page, slug)).toBeVisible();
  const [primary, sibling] = slugs;
  if (!primary || !sibling) throw new Error("Expected two staged peers");
  return [primary, sibling];
}

/** Drive one peer row to `live` through the fixture's `turn/started` producer. */
async function startPeerTurn(page: Page, slug: string): Promise<void> {
  await sendPrompt(page, `Peer turn fixture ${slug}`);
  await expectActivity(page, slug, "live");
}

test.describe("the peer dock follows each peer's own Session", () => {
  test("rows go idle -> live -> blocked -> live -> done, approvals stay fail-closed, /peer clear prunes the done row", async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    try {
      await postFixture(request, "peers/reset");
      const frames = observeFrames(page);
      await connectAndStartWorkspace(page, runFolder("peer-dock"));

      // Hidden with no peers: `PeerDock.tsx:197-199` returns null for a null
      // OR empty roster, so neither the region nor a row exists yet.
      await expect(peerDock(page)).toHaveCount(0);

      const slugs = await stagePeers(page, frames);
      const [primary, sibling] = slugs;
      // The browser really drove `peer/prepare` (no fabricated counter), and
      // each real slug is both the visible name and accessible-name prefix.
      expect(frames.calls("peer/prepare").length).toBeGreaterThan(0);
      for (const slug of slugs) {
        await expectActivity(page, slug, "idle");
        await expect(dockRow(page, slug)).toHaveAccessibleName(
          new RegExp(`^${slug} idle`),
        );
      }

      // `turn/started` on the peer's OWN Session -> the row goes live.
      await startPeerTurn(page, primary);
      const row = dockRow(page, primary);
      await expect(row).toHaveAccessibleName(
        new RegExp(`^${primary} streaming`),
      );

      // `approval/requested` on the peer's OWN Session -> blocked + `⚠ needs you`.
      await sendPrompt(page, `Peer approval fixture ${primary}`);
      await expectActivity(page, primary, "blocked");
      await expect(row).toHaveAccessibleName(/needs you/);

      // UX4-4020: App DOES thread `onApprovalRespond` now (App.tsx:1491 ->
      // peers.approvalRespond), but the sink exists ONLY while a control seat is
      // acquired (`...(controlAcquire === null ? {} : { approvalRespond })`),
      // and THIS workspace advertises no session/driver methods — so no acquire,
      // no sink, and the dock still renders no row actions (fail-closed as
      // designed). Alt+Y must stay inert here; the positive path lives in
      // peer-control.spec.ts / peer-controller.spec.ts on `peer-control-*`.
      await expect(peerDock(page).locator("[data-row-action]")).toHaveCount(0);
      await row.focus();
      await expect(row).toBeFocused();
      await row.press("Alt+KeyY");
      await expectActivity(page, primary, "blocked");
      await expect(peerDock(page).locator("[data-row-action]")).toHaveCount(0);
      // Answering a row is a no-op, so focus stays on the still-mounted row.
      await expect(row).toBeFocused();
      expect(frames.calls("peer/control")).toHaveLength(0);

      // The block clears on the peer's OWN resolution frame (`approval/decided`),
      // which the coordinator folds as `attention-resolved` -> back to live.
      await sendPrompt(page, `Peer resolve fixture ${primary}`);
      await expectActivity(page, primary, "live");

      // A second live peer: the one that must survive the prune.
      await startPeerTurn(page, sibling);

      // `turn/completed` on the peer's OWN Session -> that row lands `done`,
      // and the sibling stays live.
      await sendPrompt(page, `Peer complete fixture ${primary}`);
      await expectActivity(page, primary, "done");
      await expect(dockRow(page, primary)).toHaveAccessibleName(
        new RegExp(`^${primary} Finished`),
      );
      await expectActivity(page, sibling, "live");

      // `/peer clear` (brief 2600; TUI `clear_finished_peers` store.rs:1012-1043)
      // is a CLIENT-side prune of the ACTIVE session's FINISHED rows only.
      await sendPrompt(page, "/peer clear");
      await expect
        .poll(() => dockRow(page, primary).count(), { timeout: 15_000 })
        .toBe(0);
      await expect(dockRow(page, sibling)).toHaveCount(1);
      await expectActivity(page, sibling, "live");
      // The count lands in the composer's polite live region, in the exact
      // `peerClearAnnouncement(1)` wording (singular "peer").
      await expect(
        page.getByRole("status").filter({ hasText: "1 finished peer cleared" }),
      ).toHaveCount(1);
    } finally {
      await postFixture(request, "peers/reset");
      await postFixture(request, "terminal/reset");
    }
  });

  // T-0682 (T-0679 burn-in F-02): a finished peer belongs in the Peers dock of
  // its master, never in the workspace's plain session list — after a reload
  // that lands on ANOTHER session of the same workspace, and again after a
  // second reload back on the parent. Classification rides the server-attested
  // `peer/gather` directory, not which Session this tab has open.
  test("a finished peer stays out of the plain session list after a reload on another session", async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    try {
      await postFixture(request, "peers/reset");
      const frames = observeFrames(page);
      const folder = runFolder("peer-reload-list");
      // Attested scoped listing, like the real Core's `session/list {cwd}`.
      await scopeSessionList(request, folder);
      await connectAndStartWorkspace(page, folder);
      const workspaceName = folder.split("/").pop() ?? folder;
      const navigation = productNavigation(page);
      const parentId = await selectedSessionId(navigation);

      const [primary] = await stagePeers(page, frames);
      await startPeerTurn(page, primary);
      await sendPrompt(page, `Peer complete fixture ${primary}`);
      await expectActivity(page, primary, "done");

      // Second session in the same workspace; reload with IT selected.
      const secondId = await newSessionIn(navigation, workspaceName);
      expect(secondId).not.toBe(parentId);
      await page.reload();
      await expect(
        navigation.locator('[role="treeitem"][aria-current="page"]'),
      ).toBeVisible({ timeout: 30_000 });

      // The cold-restore coordinator asked the server which listed ids are
      // peers (session-peer-coordinator.ts noteSessions -> peer/gather).
      await expect
        .poll(
          () =>
            frames
              .calls("peer/gather")
              .filter((frame) => JSON.stringify(frame.params).includes(primary))
              .length,
          { timeout: 15_000 },
        )
        .toBeGreaterThan(0);
      // And the peer never shows as a plain session row — by id or by name.
      await expect(
        navigation.locator(
          `[role="treeitem"][data-session-id$="#peer-${primary}"]`,
        ),
      ).toHaveCount(0);
      await expect(
        navigation.getByRole("treeitem").filter({ hasText: primary }),
      ).toHaveCount(0);
      // The two plain sessions of the workspace remain listed.
      await expect(
        navigation.locator('[role="treeitem"][data-session-id]'),
      ).toHaveCount(2);

      // Back on the parent, the finished peer is a dock row again.
      await selectSession(navigation, parentId);
      await expect(dockRow(page, primary)).toBeVisible();
      await expectActivity(page, primary, "done");
    } finally {
      await postFixture(request, "peers/reset");
      await postFixture(request, "terminal/reset");
      await postFixture(request, "session-list/reset");
    }
  });
});
