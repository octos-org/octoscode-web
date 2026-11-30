import { expect, test, type Page } from "@playwright/test";
import { hidden, instrument } from "./attention-probe";
import { FIXTURE_ORIGIN, startSession } from "./fixture-session";
import {
  newSessionIn,
  openSettings,
  productNavigation,
  selectSession,
  sendPrompt,
  selectedSessionId,
} from "./sessions";

const WORKSPACE = "/workspace/attention-check";

async function settings(page: Page) {
  const dialog = await openSettings(page);
  await expect(
    dialog.getByRole("button", { name: /browser notifications/ }),
  ).toBeVisible();
  return dialog;
}

async function enable(page: Page) {
  const dialog = await settings(page);
  expect(await page.evaluate(() => window.__attentionProbe.requests)).toBe(0);
  const toggle = dialog.getByRole("button", {
    name: /browser notifications/,
  });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => window.__attentionProbe.requests)).toBe(1);
  await dialog.getByRole("button", { name: "Close settings" }).click();
}

let pageErrors: string[] = [];
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
});
test.afterEach(() => expect(pageErrors).toEqual([]));

test("a background Session completing while another is selected signals and acknowledges on return", async ({
  page,
}) => {
  await instrument(page);
  await startSession(page, WORKSPACE);
  const originalTitle = await page.title();
  await enable(page);
  const navigation = productNavigation(page);
  const sessions = navigation.locator('[role="treeitem"][data-session-id]');
  const originalSessionTitle = await selectedSessionId(navigation);
  const activity = navigation.getByRole("region", { name: "In progress" });
  await sendPrompt(page, "Continue this turn while I open another Session");
  await expect(activity.getByRole("button", { name: /Running/ })).toBeVisible();
  await newSessionIn(navigation, "attention-check");
  await expect(sessions).toHaveCount(2);
  await expect(
    navigation.locator('[title="Completed in background"]'),
  ).toBeVisible();
  await expect(activity).toHaveCount(0);
  await expect(page).toHaveTitle(`(1) ${originalTitle}`);
  expect(
    await page.evaluate(() => window.__attentionProbe.notices),
  ).toHaveLength(0);
  await selectSession(navigation, originalSessionTitle);
  await expect(page).toHaveTitle(originalTitle);
});

test("a hidden completion is acknowledged on return and never re-notified after a reload", async ({
  page,
}) => {
  await instrument(page, "granted", true);
  await startSession(page, `/workspace/attention-replay-${Date.now()}`);
  const composer = page.getByRole("textbox", { name: "Message Octos" });
  await hidden(page, true);
  await composer.fill("Say exactly OK");
  await composer.press("Enter");
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => window.__attentionProbe.notices)).length,
    )
    .toBe(1);
  // Returning to the page acknowledges the turn; a later reload replays its
  // terminal from history and must not raise the same notification again
  // while the page is visible (T-0830).
  await hidden(page, false);
  await expect(page.getByText("OK", { exact: false }).first()).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(composer).toBeEnabled();
  await expect(page.getByText("OK", { exact: false }).first()).toBeVisible();
  expect(
    await page.evaluate(() => window.__attentionProbe.notices),
  ).toHaveLength(0);
});

test("a slow service-worker notification started while hidden is dropped once the page is visible again", async ({
  page,
}) => {
  // 2s of worker registration: the completion starts the notification while
  // hidden, but delivery would happen after the user is back (T-0830).
  await instrument(page, "granted", true, 2000);
  await startSession(page, `/workspace/attention-sw-${Date.now()}`);
  await hidden(page, true);
  await sendPrompt(page, "Say exactly OK");
  await expect(page.getByText("OK", { exact: false }).first()).toBeVisible();
  await hidden(page, false);
  await page.waitForTimeout(3000);
  expect(
    await page.evaluate(() => window.__attentionProbe.notices),
  ).toHaveLength(0);
});

test("In progress appearing and collapsing never shifts sidebar targets on desktop or 390px mobile", async ({
  browser,
  page,
  request,
}) => {
  const releaseHeld = async () => {
    let heldId = "";
    await expect
      .poll(async () => {
        const body = (await (
          await request.get(`${FIXTURE_ORIGIN}/__test__/terminal/state`)
        ).json()) as { held: { session_id: string }[] };
        heldId = body.held[0]?.session_id ?? "";
        return heldId;
      })
      .not.toBe("");
    expect(
      (
        await request.post(
          `${FIXTURE_ORIGIN}/__test__/terminal/release?session_id=${encodeURIComponent(heldId)}`,
        )
      ).ok(),
    ).toBe(true);
  };

  // Desktop: stationary pointer over hover-only "New session in" lands across real completion.
  const desktopWs = `sidebar-stable-d-${Date.now()}`;
  await request.post(`${FIXTURE_ORIGIN}/__test__/terminal/reset`);
  try {
    await startSession(page, `/workspace/${desktopWs}`);
    const nav = productNavigation(page);
    const wsRow = nav.locator(
      `[data-workspace-name="${desktopWs}"] > [role="treeitem"]`,
    );
    const settings = nav.getByRole("button", { name: "Settings", exact: true });
    const activity = nav.getByRole("region", { name: "In progress" });
    const idleY = (await wsRow.boundingBox())!.y;
    const idleSettingsY = (await settings.boundingBox())!.y;

    await request.post(`${FIXTURE_ORIGIN}/__test__/terminal/hold-next`);
    await sendPrompt(page, "Hold turn while hovering workspace row");
    await expect(
      activity.getByRole("button", { name: /Running/ }),
    ).toBeVisible();
    expect((await wsRow.boundingBox())!.y).toBe(idleY);
    expect((await settings.boundingBox())!.y).toBe(idleSettingsY);

    await wsRow.hover();
    const newBtn = nav.getByRole("button", {
      name: `New session in ${desktopWs}`,
    });
    const btnBox = (await newBtn.boundingBox())!;
    await page.mouse.move(
      btnBox.x + btnBox.width / 2,
      btnBox.y + btnBox.height / 2,
    );
    await releaseHeld();
    await expect(activity).toHaveCount(0);
    expect((await wsRow.boundingBox())!.y).toBe(idleY);
    expect((await settings.boundingBox())!.y).toBe(idleSettingsY);
    await page.mouse.click(
      btnBox.x + btnBox.width / 2,
      btnBox.y + btnBox.height / 2,
    );
    await expect(nav.locator('[role="treeitem"][data-session-id]')).toHaveCount(
      2,
    );

    // 390px mobile drawer: keyboard focus and pre-collapse touch coordinates survive real completion.
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    try {
      const mobile = await mobileCtx.newPage();
      const mobileWs = `sidebar-stable-m-${Date.now()}`;
      await startSession(mobile, `/workspace/${mobileWs}`);
      const mNav = productNavigation(mobile);
      const openDrawer = async () => {
        await mobile.getByRole("button", { name: "Open sessions" }).click();
        await expect
          .poll(async () => Math.round((await mNav.boundingBox())?.x ?? -1))
          .toBe(0);
      };
      await openDrawer();
      const mWsRow = mNav.locator(
        `[data-workspace-name="${mobileWs}"] > [role="treeitem"]`,
      );
      const mActivity = mNav.getByRole("region", { name: "In progress" });
      const mIdleY = (await mWsRow.boundingBox())!.y;

      await request.post(`${FIXTURE_ORIGIN}/__test__/terminal/hold-next`);
      await mobile.keyboard.press("Escape");
      await sendPrompt(mobile, "Hold turn on mobile drawer");
      await openDrawer();
      await expect(
        mActivity.getByRole("button", { name: /Running/ }),
      ).toBeVisible();
      expect((await mWsRow.boundingBox())!.y).toBe(mIdleY);

      const wsToggle = mWsRow.locator("button").first();
      await wsToggle.focus();
      const mNewBox = (await mNav
        .getByRole("button", { name: `New session in ${mobileWs}` })
        .boundingBox())!;
      await releaseHeld();
      await expect(mActivity).toHaveCount(0);
      expect((await mWsRow.boundingBox())!.y).toBe(mIdleY);
      await expect(wsToggle).toBeFocused();
      await mobile.touchscreen.tap(
        mNewBox.x + mNewBox.width / 2,
        mNewBox.y + mNewBox.height / 2,
      );
      await openDrawer();
      await expect(
        mNav.locator('[role="treeitem"][data-session-id]'),
      ).toHaveCount(2);
    } finally {
      await mobileCtx.close();
    }
  } finally {
    await request.post(`${FIXTURE_ORIGIN}/__test__/terminal/reset`);
  }
});
