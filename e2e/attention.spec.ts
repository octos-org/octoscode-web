import {
  fixtureCommand,
  holdTerminals,
  releaseTerminal,
} from "./fixture-controls";
import { expect, test } from "@playwright/test";
import { hidden, instrument } from "./attention-probe";
import { messageBox, openSessionId, startSession } from "./fixture-session";
import { productNavigation, sendPrompt } from "./sessions";

let pageErrors: string[] = [];
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
});
test.afterEach(() => expect(pageErrors).toEqual([]));

test("a hidden completion is acknowledged on return and never re-notified after a reload", async ({
  page,
}) => {
  await instrument(page, "granted", true);
  await startSession(page, `/workspace/attention-replay-${Date.now()}`);
  const composer = messageBox(page);
  await hidden(page, true);
  await sendPrompt(page, "Say exactly OK");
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

for (const mobile of [false, true]) {
  const device = mobile ? "390px mobile" : "desktop";
  test.describe(device, () => {
    if (mobile) {
      test.use({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
    }

    test("In progress appearing and collapsing never shifts sidebar targets", async ({
      page,
      request,
    }) => {
      const workspace = `sidebar-stable-${Date.now()}`;
      await fixtureCommand(request, "terminal/reset");
      try {
        await startSession(page, `/workspace/${workspace}`);
        const nav = productNavigation(page);
        async function openDrawer() {
          await page.getByRole("button", { name: "Open sessions" }).click();
          await expect
            .poll(async () => Math.round((await nav.boundingBox())?.x ?? -1))
            .toBe(0);
        }

        if (mobile) await openDrawer();
        const row = nav.locator(
          `[data-workspace-name="${workspace}"] > [role="treeitem"]`,
        );
        const activity = nav.getByRole("region", { name: "In progress" });
        const settings = nav.getByRole("button", {
          name: "Settings",
          exact: true,
        });
        const positions = async () =>
          Promise.all(
            (mobile ? [row] : [row, settings]).map(
              async (target) => (await target.boundingBox())!.y,
            ),
          );
        const idle = await positions();

        await holdTerminals(request);
        if (mobile) await page.keyboard.press("Escape");
        await sendPrompt(page, "Hold the turn before opening another session");
        if (mobile) await openDrawer();
        await expect(
          activity.getByRole("button", { name: /Running/ }),
        ).toBeVisible();
        expect(await positions()).toEqual(idle);

        const workspaceToggle = row.locator("button").first();
        if (mobile) await workspaceToggle.focus();
        else await row.hover();
        const target = nav.getByRole("button", {
          name: `New session in ${workspace}`,
        });
        // Reuse the original coordinates across completion, as a stationary pointer would.
        const { x, y, width, height } = (await target.boundingBox())!;
        if (!mobile) await page.mouse.move(x + width / 2, y + height / 2);
        await releaseTerminal(request, await openSessionId(page));
        await expect(activity).toHaveCount(0);
        expect(await positions()).toEqual(idle);
        if (mobile) {
          await expect(workspaceToggle).toBeFocused();
          await page.touchscreen.tap(x + width / 2, y + height / 2);
          await openDrawer();
        } else {
          await page.mouse.click(x + width / 2, y + height / 2);
        }
        await expect(
          nav.locator('[role="treeitem"][data-session-id]'),
        ).toHaveCount(2);
      } finally {
        await fixtureCommand(request, "terminal/reset");
      }
    });
  });
}
