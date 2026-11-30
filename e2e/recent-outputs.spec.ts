import { expect, test } from "@playwright/test";
import {
  connectAndStartWorkspace,
  FIXTURE_ORIGIN,
  openSessionId,
} from "./fixture-session";

test("Recent outputs lists cross-session deliveries, filters, previews, and jumps back on desktop and 390px phone", async ({
  page,
  request,
}) => {
  const deliver = async (sessionId: string, name: string) => {
    const res = await request.post(
      `${FIXTURE_ORIGIN}/__test__/deliver-file?session_id=${encodeURIComponent(sessionId)}&name=${name}`,
    );
    expect(res.ok()).toBe(true);
    await expect(page.locator(`[data-attachment="${name}"]`)).toBeVisible();
  };

  const cwdA = `/workspace/recent-a-${Date.now()}`;
  const cwdB = `/workspace/recent-b-${Date.now()}`;
  await connectAndStartWorkspace(page, cwdA);
  await deliver(await openSessionId(page), "brief.md");

  await page.getByRole("button", { name: "Add workspace" }).click();
  const add = page.getByRole("dialog", { name: "Add workspace" });
  await add.getByLabel("Server workspace path").fill(cwdB);
  await add
    .getByRole("button", { name: /^(Add & Start|Start session)$/ })
    .click();
  await expect(page.getByText(cwdB, { exact: true })).toBeVisible();
  await deliver(await openSessionId(page), "chart.png");

  const navBtn = page.getByRole("button", {
    name: "Recent outputs",
    exact: true,
  });
  await navBtn.click();
  const region = page.getByRole("region", { name: "Recent outputs" });
  const chart = region.getByRole("button", { name: /chart\.png/ });
  const brief = region.getByRole("button", { name: /brief\.md/ });
  await expect(chart).toBeVisible();
  await expect(brief).toBeVisible();

  await region.getByRole("button", { name: /^Documents/ }).click();
  await expect(brief).toBeVisible();
  await expect(chart).toHaveCount(0);

  await brief.click();
  await expect(region.getByRole("heading", { name: "brief.md" })).toBeVisible();
  await region.getByRole("button", { name: "Open source session" }).click();
  await expect(page.getByText(cwdA, { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open sessions" }).click();
  await page
    .getByRole("dialog", { name: "Sessions and workspaces" })
    .getByRole("button", { name: "Recent outputs", exact: true })
    .click();
  await chart.click();
  await expect(
    region.getByRole("button", { name: "Back to list" }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBe(0);
});
