import { expect, test } from "@playwright/test";
import {
  holdTerminals,
  releaseTerminal,
  terminalHeld,
} from "./fixture-controls";
import { connectAndStartWorkspace, FIXTURE_ORIGIN } from "./fixture-session";
import { observeSent } from "./turn-observers";

test("respects system reduced motion, persists override, and keeps progress readable", async ({
  page,
  request,
}) => {
  const root = page.locator("html");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await connectAndStartWorkspace(page, "/srv/work/reduced-motion");
  await expect(root).toHaveAttribute("data-reduced-motion", "true");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(root).not.toHaveAttribute("data-reduced-motion", "true");

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-setting="motion"]').selectOption("reduce");
  await page.getByRole("button", { name: "Save browser preferences" }).click();
  await page.reload();
  await expect(root).toHaveAttribute("data-reduced-motion", "true");
  const keys = await page.evaluate(() =>
    Object.keys(JSON.parse(localStorage.getItem("octoscode.web.display.v1")!)),
  );
  expect(keys).not.toEqual(expect.arrayContaining(["token", "sessionId"]));

  const starts = observeSent(page, "turn/start");
  await holdTerminals(request);
  try {
    await page
      .locator(".composer textarea")
      .fill("Check reduced-motion status");
    await page.locator(".send-button").click();
    await expect.poll(() => starts().length).toBe(1);
    const sessionId = String(starts()[0]!.session_id);
    await terminalHeld(request, sessionId);

    const status = page
      .locator("[class*='thinkingIndicator'] > span:last-child")
      .first();
    await expect(status).toBeVisible();
    const reduced = await status.evaluate((el) => ({
      anim: getComputedStyle(el).animationName,
      color: getComputedStyle(el).color,
      running: document.getAnimations().length,
    }));
    expect(reduced).toMatchObject({ anim: "none", running: 0 });
    expect(reduced.color).not.toBe("rgba(0, 0, 0, 0)");

    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.locator('[data-setting="motion"]').selectOption("system");
    await page
      .getByRole("button", { name: "Save browser preferences" })
      .click();
    await page.keyboard.press("Escape");
    await expect(root).not.toHaveAttribute("data-reduced-motion", "true");
    await expect
      .poll(() => status.evaluate((el) => getComputedStyle(el).animationName))
      .not.toBe("none");
    await releaseTerminal(request, sessionId);
  } finally {
    await request.post(`${FIXTURE_ORIGIN}/__test__/terminal/reset`);
  }
});
