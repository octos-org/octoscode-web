import {
  connectAndStartWorkspace,
  deliverFile,
  openSessionId,
  previewDelivery,
} from "./fixture-session";
import { expect, test } from "@playwright/test";

type Win = { __stay?: string; __revokes?: number };

test("reply/artifact lightbox zoom, download, Escape/Back return, and 390px pinch", async ({
  page,
  request,
}) => {
  await connectAndStartWorkspace(page, `/workspace/lightbox-${Date.now()}`);
  const sid = await openSessionId(page);
  await deliverFile(request, sid, "chart.png");
  const draft = page.getByRole("textbox", { name: "Message Octos" });
  await draft.fill("Keep draft across lightbox back");
  await page.evaluate(() => {
    const w = window as Win;
    w.__stay = "ok";
    w.__revokes = 0;
    const orig = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (u) => (
      (w.__revokes = (w.__revokes ?? 0) + 1),
      orig(u)
    );
  });

  const btn = page.getByRole("button", { name: "View chart.png full screen" });
  await btn.click();
  const dlg = page.getByRole("dialog", { name: "chart.png" });
  const stage = dlg.locator("[data-image-lightbox-stage]");
  await expect(dlg.getByRole("img", { name: "chart.png" })).toBeVisible();
  await dlg.getByRole("button", { name: "Zoom in" }).click();
  await expect(stage).toHaveAttribute("data-zoom-percent", "125");
  await page.keyboard.press("+");
  await expect(stage).toHaveAttribute("data-zoom-percent", "156");
  await page.keyboard.press("0");
  await expect(stage).toHaveAttribute("data-zoom-percent", "100");

  const dl = page.waitForEvent("download");
  await dlg.getByRole("button", { name: "Download chart.png" }).click();
  expect((await dl).suggestedFilename()).toBe("chart.png");
  await page.waitForTimeout(50);
  expect(await page.evaluate(() => (window as Win).__revokes)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(btn).toBeFocused();

  const svg = await previewDelivery(page, sid, "diagram.svg");
  await svg.preview.getByRole("button", { name: /diagram\.svg full/ }).click();
  const svgDlg = page.getByRole("dialog", { name: "diagram.svg" });
  await expect(svgDlg.getByRole("img")).toBeVisible();
  await page.goBack();
  await expect(svgDlg).toHaveCount(0);
  await expect(draft).toHaveValue("Keep draft across lightbox back");
  expect(await page.evaluate(() => (window as Win).__stay)).toBe("ok");

  await deliverFile(request, sid, "broken.png", { body: Buffer.from("bad") });
  await expect(page.locator('[data-attachment="broken.png"]')).toContainText(
    "This image can't be shown.",
  );

  await page.setViewportSize({ width: 390, height: 844 });
  let downloads = 0;
  page.on("download", () => (downloads += 1));
  await btn.click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBe(0);
  await stage.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const ev = (t: string, id: number, dx: number, dy: number) =>
      el.dispatchEvent(
        new PointerEvent(t, {
          pointerId: id,
          pointerType: "touch",
          clientX: cx + dx,
          clientY: cy + dy,
          bubbles: true,
        }),
      );
    ev("pointerdown", 1, -25, 0);
    ev("pointerdown", 2, 25, 0);
    ev("pointermove", 1, -55, 0);
    ev("pointermove", 2, 55, 0);
    ev("pointerup", 2, 55, 0);
    ev("pointermove", 1, -25, 20);
    ev("pointerup", 1, -25, 20);
  });
  expect(Number(await stage.getAttribute("data-zoom-percent"))).toBeGreaterThan(
    150,
  );
  expect(downloads).toBe(0);
  await dlg.getByRole("button", { name: "Close image viewer" }).click();
  await expect(dlg).toHaveCount(0);
});
