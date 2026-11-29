import { expect, test, type Page } from "@playwright/test";
import { instrument, hidden } from "./attention-probe";
import { FIXTURE_ORIGIN, startSession } from "./fixture-session";
import { observeFrames } from "./turn-observers";
import {
  openSettings,
  productNavigation,
  selectedSessionId,
  sendPrompt,
} from "./sessions";

/** Probe notices on the stubbed Notification API. */
const notices = (page: Page) =>
  page.evaluate(() => window.__attentionProbe.notices);

async function sessionIdOf(page: Page): Promise<string> {
  const row = await selectedSessionId(productNavigation(page));
  const parsed = JSON.parse(row) as unknown;
  return Array.isArray(parsed) ? String(parsed.at(-1)) : row;
}

test("completion, approval and failure notify once while hidden; visible return never repeats", async ({
  page,
  request,
}) => {
  await instrument(page, "granted", true);
  await startSession(page, `/workspace/bg-notify-${Date.now()}`);
  const composer = page.getByRole("textbox", { name: "Message Octos" });

  // Class 1: a turn completing while the page is hidden.
  await hidden(page, true);
  await composer.fill("Say exactly OK");
  await composer.press("Enter");
  await expect.poll(async () => (await notices(page)).length).toBe(1);
  expect((await notices(page))[0]!.body).toBe("A task finished.");

  // Returning to the page acknowledges it; nothing repeats on a reload.
  await hidden(page, false);
  await expect(page.getByText("OK", { exact: false }).first()).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(composer).toBeEnabled();
  // No duplicate: the replayed terminal must not re-notify after a reload.
  expect((await notices(page)).length).toBe(0);

  // Class 2: an approval request arriving while hidden notifies and clicking
  // the notification focuses its session without approving anything.
  const frames = observeFrames(page);
  await page
    .getByRole("button", { name: /Session settings|Workspace write/ })
    .first()
    .click();
  const sessionSettings = page.getByRole("dialog", {
    name: "Session settings",
  });
  await sessionSettings
    .locator('button[aria-haspopup="menu"]')
    .filter({ hasText: /Write|Read/ })
    .first()
    .click();
  await page
    .getByRole("menuitemradio", { name: /^Read only · Network blocked/ })
    .click();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Session settings" }),
  ).toHaveCount(0);
  await page.reload();
  await expect(composer).toBeEnabled();
  await hidden(page, true);
  await composer.fill("Fail a write and ask to work around it");
  await composer.press("Enter");
  await expect.poll(async () => (await notices(page)).length).toBe(1);
  expect((await notices(page))[0]!.body).toBe(
    "A task needs your approval or an answer.",
  );
  await hidden(page, false);
  const approval = page.getByRole("dialog", { name: "Run product checks?" });
  await expect(approval).toBeVisible();
  expect(frames.calls("approval/respond")).toHaveLength(0);

  // Class 3: a task failing in this Session while hidden (task/updated is
  // what Core emits when a task worker fails). The page is hidden again.
  await hidden(page, true);
  await request.post(
    `${FIXTURE_ORIGIN}/__test__/attention/task-updated?session_id=${encodeURIComponent(await sessionIdOf(page))}&state=failed`,
  );
  await expect
    .poll(
      async () =>
        (await notices(page)).some((n) => n.body === "A task failed."),
      { timeout: 15000 },
    )
    .toBe(true);
  await hidden(page, false);
});

test("muting this session suppresses its notifications, unmuting restores them", async ({
  page,
}) => {
  await instrument(page, "granted", true);
  await startSession(page, `/workspace/bg-mute-${Date.now()}`);
  const composer = page.getByRole("textbox", { name: "Message Octos" });
  const settings = await openSettings(page);
  await settings.getByLabel("Mute this session").click();
  await expect(settings.getByLabel("Mute this session")).toBeChecked();
  await settings.getByRole("button", { name: "Close settings" }).click();
  await hidden(page, true);
  await composer.fill("Say exactly OK");
  await composer.press("Enter");
  // Flaky-safe negative: the badge marks completion, but a muted session
  // must not raise a desktop notification.
  await expect
    .poll(async () => await page.title(), { timeout: 8000 })
    .toContain("(1)");
  expect((await notices(page)).length).toBe(0);
  await hidden(page, false);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(composer).toBeEnabled();
  const again = await openSettings(page);
  await again.getByLabel("Mute this session").click();
  await expect(again.getByLabel("Mute this session")).not.toBeChecked();
  await again.getByRole("button", { name: "Close settings" }).click();
  await hidden(page, true);
  await composer.fill("Say OK again");
  await composer.press("Enter");
  await expect.poll(async () => (await notices(page)).length).toBe(1);
  expect((await notices(page))[0]!.body).toBe("A task finished.");
  await hidden(page, false);
});
