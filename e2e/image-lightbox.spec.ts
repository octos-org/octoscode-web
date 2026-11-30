import { expect, test } from "@playwright/test";
import {
  connectAndStartWorkspace,
  FIXTURE_ORIGIN,
  openSessionId,
  previewDelivery,
} from "./fixture-session";

test("opens reply and artifact images/SVGs full screen with zoom, download, Escape focus return, and 390px pinch", async ({
  page,
  request,
}) => {
  await connectAndStartWorkspace(page, `/workspace/lightbox-${Date.now()}`);
  const sessionId = await openSessionId(page);
  const deliver = (name: string, body?: Buffer) =>
    request.post(
      `${FIXTURE_ORIGIN}/__test__/deliver-file?session_id=${encodeURIComponent(sessionId)}&name=${encodeURIComponent(name)}`,
      body ? { data: body } : {},
    );

  expect((await deliver("chart.png")).ok()).toBe(true);
  const thumbBtn = page.getByRole("button", {
    name: "View chart.png full screen",
  });
  await thumbBtn.click();

  const dialog = page.getByRole("dialog", { name: "chart.png" });
  const stage = dialog.locator("[data-image-lightbox-stage]");
  await expect(dialog.getByRole("img", { name: "chart.png" })).toBeVisible();
  await dialog.getByRole("button", { name: "Zoom in" }).click();
  await expect(stage).toHaveAttribute("data-zoom-percent", "125");
  await page.keyboard.press("+");
  await expect(stage).toHaveAttribute("data-zoom-percent", "156");
  await page.keyboard.press("0");
  await expect(stage).toHaveAttribute("data-zoom-percent", "100");

  const dl = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download chart.png" }).click();
  expect((await dl).suggestedFilename()).toBe("chart.png");
  await page.keyboard.press("Escape");
  await expect(thumbBtn).toBeFocused();

  const svg = await previewDelivery(page, sessionId, "diagram.svg");
  const svgBtn = svg.preview.getByRole("button", {
    name: "View diagram.svg full screen",
  });
  await svgBtn.click();
  await expect(
    page.getByRole("dialog", { name: "diagram.svg" }).getByRole("img"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(svgBtn).toBeFocused();

  expect((await deliver("broken.png", Buffer.from("bad"))).ok()).toBe(true);
  await expect(page.locator('[data-attachment="broken.png"]')).toContainText(
    "This image can't be shown.",
  );

  await page.setViewportSize({ width: 390, height: 844 });
  let downloads = 0;
  page.on("download", () => (downloads += 1));
  await thumbBtn.click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBe(0);
  await stage.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const steps: [string, number, number, number][] = [
      ["pointerdown", 1, -25, 0],
      ["pointerdown", 2, 25, 0],
      ["pointermove", 1, -55, 0],
      ["pointermove", 2, 55, 0],
      ["pointerup", 2, 55, 0],
      ["pointermove", 1, -25, 20],
      ["pointerup", 1, -25, 20],
    ];
    for (const [type, pointerId, dx, dy] of steps) {
      el.dispatchEvent(
        new PointerEvent(type, {
          pointerId,
          pointerType: "touch",
          clientX: r.left + r.width / 2 + dx,
          clientY: r.top + r.height / 2 + dy,
          bubbles: true,
        }),
      );
    }
  });
  expect(Number(await stage.getAttribute("data-zoom-percent"))).toBeGreaterThan(
    150,
  );
  expect(downloads).toBe(0);
  await dialog.getByRole("button", { name: "Close image viewer" }).click();
  await expect(dialog).toHaveCount(0);
});
