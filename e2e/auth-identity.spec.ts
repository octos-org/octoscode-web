import { expect, test } from "@playwright/test";
import { submitConnection } from "./fixture-session";

test("rejects invalid auth before the product shell is ever mounted", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => {
    const watch = { seen: false };
    const scan = () => {
      if (document.querySelector('[aria-label="Product navigation"]')) {
        watch.seen = true;
      }
    };
    const observer = new MutationObserver(scan);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    Object.assign(window, { __octosFixtureShellWatch: watch });
    scan();
  });

  await submitConnection(page, "fixture-invalid-auth-token");

  // prettier-ignore
  await expect(page.locator('[role="alert"]')).toContainText("Could not connect",);
  await expect(page.locator("#connection-title")).toBeVisible();
  await expect(page.locator("aside")).toHaveCount(0);
  // prettier-ignore
  await expect(page.getByRole("region", { name: /Choose a workspace|Add workspace/ }),).toHaveCount(0);
  const shellWasSeen = await page.evaluate(
    () =>
      (
        window as typeof window & {
          __octosFixtureShellWatch?: { seen: boolean };
        }
      ).__octosFixtureShellWatch?.seen ?? false,
  );
  expect(shellWasSeen).toBe(false);
});
