import { postFixture } from "./fixture-controls";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { connectAndStartWorkspace, runFolder } from "./fixture-session.ts";
import { productNavigation } from "./sessions";

import { onSent } from "./turn-observers";

const CHOSEN_LANE = "lane-primary";
const CONTROL_METHOD = "peer/control";
const DISPATCH_METHOD = "peer/dispatch";
const ACQUIRE_METHOD = "session/driver/acquire";
/** The mock's FIXED adopted peer turn a dispatch receipt reports
 *  (`PEER_DISPATCH_ADOPTED_TURN_ID`, mock-ui-server.mjs:157). The row targets
 *  THIS turn, never the master/staging turn. */
const ADOPTED_TURN_ID = "00000000-0000-4000-8000-0000000000d1";
/** Bounded §6 refusal copy (peer-*-commands.ts label tables). */
const FENCE_STALE = "Your control of this session expired";
const DISPATCH_MODEL_UNAVAILABLE =
  "That model is not configured on this server";
/** The raw server detail the bounded label must NOT leak (mock :2564/:2620). */
const RAW_STALE_COPY = "fixture fence stale";
const RAW_DISPATCH_COPY = "driver operation refused: peer/dispatch";

const fleetEntry = (page: Page): Locator =>
  productNavigation(page).locator('[data-fleet-nav="entry"]');
/** The Fleet surface (FleetView.tsx:161). */
const fleet = (page: Page): Locator =>
  // Round-2 routing (judge #1) mounts Fleet inside the routed pane wrapper
  // (`div.conversation.fleet-pane`, App.tsx) — a PLAIN div, so the labelled
  // region is now the FleetView root alone. The Start-form filter stays: it
  // pins the surface that owns the form rather than any labelled ancestor.
  page
    .locator('section[aria-label="Fleet"]')
    .filter({ has: page.locator('[data-fleet-form="start"]') });
const fleetModel = (page: Page): Locator =>
  fleet(page).locator('[data-fleet-field="model"]');
const fleetBrief = (page: Page): Locator =>
  fleet(page).locator('[data-fleet-field="brief"]');
const fleetStart = (page: Page): Locator =>
  fleet(page).locator('[data-fleet-action="start"]');
const fleetRows = (page: Page): Locator =>
  fleet(page).locator("[data-fleet-row]");
const fleetRow = (page: Page, slug: string): Locator =>
  fleet(page).locator(`[data-fleet-row="${slug}"]`);
const fleetAction = (page: Page, slug: string, action: string): Locator =>
  fleetRow(page, slug).locator(`[data-fleet-action="${action}"]`);
/** §4.3: the row's OWN inline steer text (`data-fleet-field="steer-<slug>"`). */
const fleetSteerInput = (page: Page, slug: string): Locator =>
  fleetRow(page, slug).locator(`[data-fleet-field="steer-${slug}"]`);

function wire(page: Page) {
  const sent: {
    method: string;
    sessionId?: string;
    detail?: string;
    operationId: string | undefined;
    steerText?: string;
    expectedTurnId?: string;
  }[] = [];
  onSent(page, ({ method, params }) => {
    sent.push({
      method: method!,
      sessionId: params?.session_id,
      detail: params?.model ?? params?.command?.kind,
      operationId:
        typeof params?.operation_id === "string"
          ? params.operation_id
          : undefined,
      steerText: params?.command?.input?.[0]?.text,
      expectedTurnId: params?.expected_turn_id,
    });
  });
  return {
    sent,
    calls: (method: string) => sent.filter((frame) => frame.method === method),
  };
}

/** Open Fleet through the sidebar entry (§3: Sessions · Fleet · Settings). */
async function openFleet(page: Page): Promise<void> {
  await expect(fleetEntry(page)).toBeVisible();
  await fleetEntry(page).press("Enter");
  await expect(fleet(page)).toBeVisible();
}

/**
 * Start ONE peer through Fleet's OWN form — a REAL `selectOption` on the model
 * picker plus keystrokes in Brief (§4.3: Start is the only implicit
 * acquisition, and it dispatches once with a minted operation id).
 */
async function startPeer(
  page: Page,
  lane: string = CHOSEN_LANE,
): Promise<void> {
  await expect(fleetModel(page)).toBeEnabled();
  await fleetModel(page).selectOption(lane);
  await fleetBrief(page).fill("Fleet start brief\nsecond line is the detail");
  await expect(fleetStart(page)).toBeEnabled();
  await fleetStart(page).press("Enter");
}

/** The slug of THE adopted fleet row, read from Fleet's own DOM. */
async function adoptedRowSlug(page: Page): Promise<string> {
  await expect(fleetRows(page)).toHaveCount(1);
  const slug = await fleetRows(page).getAttribute("data-fleet-row");
  expect(slug).toBeTruthy();
  return slug as string;
}

/** A default-variant `peer-control-*` folder owned by this test run. */
const fleetFolder = (name: string): string => runFolder(`peer-control-${name}`);

/** The master Session this page opened first, from its own `session/open`. */
function masterSession(w: ReturnType<typeof wire>): string {
  const master = w.sent.find(
    (frame) =>
      frame.method === "session/open" && typeof frame.sessionId === "string",
  )?.sessionId;
  expect(master).toBeTruthy();
  return master as string;
}

test.describe("Fleet view (migrated console semantics)", () => {
  // ------------------------------------- Start -> adopted row -> row actions
  test("Start opens only with model and brief, dispatches once per Start, and the row's Steer, Approve and Stop each send one frame", async ({
    page,
    request,
  }) => {
    await postFixture(request, "peers/reset");
    const w = wire(page);
    await connectAndStartWorkspace(page, fleetFolder("fleet-start"));
    await openFleet(page);

    // The Start gate: a model AND a brief; clearing the brief closes it again.
    await expect(fleetStart(page)).toBeDisabled();
    await fleetModel(page).selectOption(CHOSEN_LANE);
    await expect(fleetStart(page)).toBeDisabled();
    await fleetBrief(page).fill("gate brief");
    await expect(fleetStart(page)).toBeEnabled();
    await fleetBrief(page).fill("");
    await expect(fleetStart(page)).toBeDisabled();

    // §4.3 wire order: acquire FIRST, then exactly one dispatch.
    await startPeer(page);
    await expect
      .poll(() => w.calls(ACQUIRE_METHOD).length)
      .toBeGreaterThanOrEqual(1);
    await expect.poll(() => w.calls(DISPATCH_METHOD).length).toBe(1);
    const acquireIndex = w.sent.findIndex(
      (frame) => frame.method === ACQUIRE_METHOD,
    );
    const dispatchIndex = w.sent.findIndex(
      (frame) => frame.method === DISPATCH_METHOD,
    );
    expect(acquireIndex).toBeGreaterThanOrEqual(0);
    expect(dispatchIndex).toBeGreaterThan(acquireIndex);
    const first = w.calls(DISPATCH_METHOD)[0];
    expect(first?.detail).toBe(CHOSEN_LANE);
    expect(first?.operationId).toBeTruthy();

    // The accepted dispatch stages the adopted peer Session, so a row renders,
    // named "Peer N" — never a raw slug as identity (§4.3).
    const slug = await adoptedRowSlug(page);
    await expect(fleetRow(page, slug)).toHaveAttribute(
      "aria-label",
      /^Peer \d+, /,
    );

    // Steer: a blank row draft fails closed; the frame carries the OPERATOR's
    // text and targets the ADOPTED turn.
    let before = w.calls(CONTROL_METHOD).length;
    const steer = fleetAction(page, slug, "steer");
    await expect(steer).toBeDisabled();
    await fleetSteerInput(page, slug).fill("octopus");
    await expect(steer).toBeEnabled();
    await steer.press("Enter");
    await expect.poll(() => w.calls(CONTROL_METHOD).length).toBe(before + 1);
    const steered = w.calls(CONTROL_METHOD)[before];
    expect(steered?.detail).toBe("steer");
    expect(steered?.steerText).toBe("octopus");
    expect(steered?.expectedTurnId).toBe(ADOPTED_TURN_ID);

    // §4.4 / Round 4 C5: Approve is offered only while the row actually waits
    // for an approval. The root composer cannot raise one: Start's acquire
    // holds the external fence, so the fixture emits the peer's OWN
    // `turn/started` + `approval/requested` on the same owner socket.
    await expect(fleetAction(page, slug, "approve")).toHaveCount(0);
    const master = masterSession(w);
    const drive = async (kind: string) => {
      const response = await postFixture(
        request,
        `peer-control/peer-activity?session_id=${encodeURIComponent(
          master,
        )}&kind=${kind}&slug=${encodeURIComponent(slug)}`,
      );
      expect(response.status()).toBe(204);
    };
    await drive("turn");
    await drive("approval");
    // The row settles once the coordinator has attributed the peer's own
    // approval, which can outlast the default 5 s budget.
    await expect(fleetRow(page, slug)).toHaveAttribute(
      "data-fleet-status",
      "Waiting for your approval",
      { timeout: 20_000 },
    );
    before = w.calls(CONTROL_METHOD).length;
    await fleetAction(page, slug, "approve").press("Enter");
    await expect.poll(() => w.calls(CONTROL_METHOD).length).toBe(before + 1);
    expect(w.calls(CONTROL_METHOD)[before]?.detail).toBe("approval_respond");

    // Stop sends one interrupt.
    before = w.calls(CONTROL_METHOD).length;
    await fleetAction(page, slug, "stop").press("Enter");
    await expect.poll(() => w.calls(CONTROL_METHOD).length).toBe(before + 1);
    expect(w.calls(CONTROL_METHOD)[before]?.detail).toBe("interrupt");

    // A second Start mints a DISTINCT operation id (no accidental replay).
    await startPeer(page);
    await expect.poll(() => w.calls(DISPATCH_METHOD).length).toBe(2);
    const second = w.calls(DISPATCH_METHOD)[1]?.operationId;
    expect(second).toBeTruthy();
    expect(second).not.toBe(first?.operationId);
  });

  // --------------------------------------------------------- refusals
  test("a refused dispatch shows its bounded label, never server copy, and Start tries again with a NEW request until one is accepted", async ({
    page,
    request,
  }) => {
    const w = wire(page);
    await connectAndStartWorkspace(page, fleetFolder("fleet-refusals"));
    const master = masterSession(w);
    const variant = async (name: string) => {
      const response = await postFixture(
        request,
        `peer-control/variant?session_id=${encodeURIComponent(
          master,
        )}&variant=${name}`,
      );
      expect(response.status()).toBe(204);
    };

    // This Session's lease is stale: the dispatch is refused with the typed
    // `driver_fence_stale`, rendered through the §6 label on the row.
    await variant("stale");
    await openFleet(page);
    await startPeer(page);
    await expect.poll(() => w.calls(DISPATCH_METHOD).length).toBe(1);
    await expect(fleet(page)).toContainText(FENCE_STALE);
    await expect(fleet(page)).not.toContainText(RAW_STALE_COPY);
    await expect(fleet(page)).not.toContainText(RAW_DISPATCH_COPY);

    // Pressing Start again needs no reload and no edit: a refusal started
    // nothing, so this is a NEW request (fresh operation id), now refused
    // because the lane's model is not configured (`driver_model_unavailable`).
    await variant("refused");
    await expect(fleetStart(page)).toBeEnabled();
    await fleetStart(page).press("Enter");
    await expect.poll(() => w.calls(DISPATCH_METHOD).length).toBe(2);
    await expect(fleet(page)).toContainText(DISPATCH_MODEL_UNAVAILABLE);
    await expect(fleet(page)).not.toContainText(FENCE_STALE);
    await expect(fleet(page)).not.toContainText(RAW_DISPATCH_COPY);
    await expect(fleet(page)).not.toContainText("-32602");
    await expect(fleet(page)).not.toContainText("payload_digest");

    // The operator rewrites the brief once the server accepts again: the
    // third request is dispatched with its own id and adopts a row.
    await variant("accepted");
    await fleetBrief(page).fill("Second try after the refusals");
    await fleetStart(page).press("Enter");
    await expect.poll(() => w.calls(DISPATCH_METHOD).length).toBe(3);
    const ids = w.calls(DISPATCH_METHOD).map((frame) => frame.operationId);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(3);
    await adoptedRowSlug(page);
    await expect(fleet(page)).not.toContainText(DISPATCH_MODEL_UNAVAILABLE);
  });
});
