import { deferred } from "../apps/web/src/test-fixtures/deferred";
import { expect, test, type Page } from "@playwright/test";

import { axeViolations } from "./axe";
import {
  messageBox,
  runFolder,
  startSession,
  submitWithEnter,
} from "./fixture-session";
import { productNavigation, stopButton } from "./sessions";

function connect(page: Page) {
  return startSession(
    page,
    runFolder(`cross-browser-${test.info().project.name}`),
  );
}

test("a workspace sends a prompt, reopens durable history and restores an unsent draft", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Delay the module when it executes, including when WebKit serves it from cache.
  let stripGate: Promise<void> | undefined;
  await page.exposeFunction("waitForStatusStrip", () => stripGate);
  await page.route("**/SessionStatusStrip-*.js", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: `await window.waitForStatusStrip();\n${await response.text()}`,
    });
  });
  await connect(page);
  const input = messageBox(page);
  const history = page.getByRole("heading", {
    name: "Durable coding transcript",
  });
  await submitWithEnter(input, "Show the Markdown transcript surface");
  await expect(history).toBeVisible();
  await submitWithEnter(
    input,
    "Reply with a brief explanation of the workspace",
  );
  await expect(page.locator(".timeline .entry-assistant").last()).toContainText(
    "Completed with pnpm check",
  );
  await expect(stopButton(page)).toBeHidden();
  await input.fill("尚未发送\n保留我的草稿");
  const status = page.getByRole("button", { name: /^Session settings:/ });
  const strip = deferred<void>();
  stripGate = strip.promise;
  await page.reload({ waitUntil: "domcontentloaded" });
  try {
    await expect(history).toBeVisible();
    await expect(input).toHaveValue("尚未发送\n保留我的草稿");
    await expect(status).toBeHidden();
  } finally {
    strip.resolve();
  }
  await expect(status).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copy code block" }),
  ).toBeVisible();
  await page.locator(".md-code-block").first().scrollIntoViewIfNeeded();
  await expect(page.locator(".md-code-block pre.shiki").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("workspace pages and search dialogs have no serious or critical accessibility violations", async ({
  page,
}) => {
  test.slow();
  const check = async (surface: string) => {
    const violations = await axeViolations(page);
    expect(
      violations.filter(
        ({ impact }) => impact === "serious" || impact === "critical",
      ),
      surface,
    ).toEqual([]);
  };
  await connect(page);
  await check("Workspace");
  const sidebar = productNavigation(page);
  for (const name of [
    "Scheduled tasks",
    "Usage",
    "Recent outputs",
    "Expert teams",
    "Agents",
  ]) {
    await sidebar.getByRole("button", { name, exact: true }).click();
    const heading = name === "Agents" ? "Fleet" : name;
    await expect(
      page.getByRole("heading", { name: heading, exact: true }).first(),
    ).toBeVisible();
    await check(name);
  }
  await sidebar.getByRole("button", { name: "Search everything" }).click();
  await page.getByRole("combobox").fill("dark");
  await expect(page.getByRole("option").first()).toBeVisible();
  await check("Search and commands");
  await page.keyboard.press("Escape");
  await sidebar.getByRole("button", { name: "Settings", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Search settings" });
  await search.fill("dark");
  await expect(
    page.getByRole("button", { name: /Light \/ dark appearance/ }),
  ).toBeVisible();
  await check("Settings search results");
});

test("theme choice and keyboard Settings navigation work with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await connect(page);
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  await settings.focus();
  await expect(settings).toBeFocused();
  await settings.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Settings", exact: true });
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("region", { name: "Light / dark appearance" })
    .getByRole("radio", { name: "Dark", exact: true })
    .check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.keyboard.press("Tab");
  expect(
    await dialog.evaluate((el) => el.contains(document.activeElement)),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(settings).toBeFocused();
  await page.reload();
  await expect(messageBox(page)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
