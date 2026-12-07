import {
  openSessionId,
  previewDelivery,
  startSession,
} from "./fixture-session";
import { expect, test } from "@playwright/test";

test("keeps HTML and SVG scripts and network access inert", async ({
  page,
}) => {
  await startSession(page, `/workspace/artifact-preview-${Date.now()}`);
  const sessionId = await openSessionId(page);
  const leaks: string[] = [];
  await page.route("**/__test__/*-leak", (route) => {
    leaks.push(route.request().url());
    return route.abort();
  });

  const html = await previewDelivery(page, sessionId, "index.html");
  const htmlFrame = html.preview.frameLocator("iframe");
  // prettier-ignore
  await expect(htmlFrame.getByRole("heading", { name: "Safe HTML artifact" }),).toBeVisible();
  // The fixtures' scripts mark the document if they ever run.
  await expect(htmlFrame.locator("[data-script-executed]")).toHaveCount(0);
  // prettier-ignore
  await expect(htmlFrame.locator("body").locator("a, form, meta, link, base"),).toHaveCount(0);
  await htmlFrame.getByText("Inert artifact link").click();
  await expect(page).toHaveURL(/\?s=/);

  const svg = await previewDelivery(page, sessionId, "diagram.svg");
  const svgFrame = svg.preview.frameLocator("iframe");
  await expect(svgFrame.getByText("Safe SVG artifact")).toBeVisible();
  await expect(svgFrame.locator("[data-script-executed]")).toHaveCount(0);
  await expect(svgFrame.locator("a")).toHaveCount(0);
  await svgFrame.getByText("Safe SVG artifact").click();
  await page.waitForTimeout(100);
  expect(leaks).toEqual([]);
});
