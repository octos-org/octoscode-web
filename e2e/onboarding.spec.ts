import { expect, test } from "@playwright/test";
import {
  composingKey,
  submitWithEnter,
  authenticate,
  COMPOSER_PLACEHOLDER,
  FIXTURE_ORIGIN,
  FIXTURE_TOKEN,
} from "./fixture-session";
import { observeSent } from "./turn-observers";

test("validates the address without opening a socket and leaves focus on the correction", async ({
  page,
}) => {
  let sockets = 0;
  await page.goto("/");
  page.on("websocket", () => sockets++);
  const address = page.getByLabel("Server origin");
  await submitWithEnter(address, "not a server address");
  await expect(page.getByRole("alert")).toContainText(
    "Enter a complete address",
  );
  await expect(address).toBeFocused();
  await expect(address).toHaveAttribute("aria-invalid", "true");
  expect(sockets).toBe(0);

  await submitWithEnter(
    address,
    `${FIXTURE_ORIGIN}?token=must-not-be-remembered`,
  );
  await expect(page.getByRole("alert")).toContainText(
    "Enter your access token in its own field",
  );
  expect(sockets).toBe(0);
  await page.getByRole("button", { name: "Use this page" }).click();
  await expect(address).toHaveValue(new URL(page.url()).origin);
  await expect(address).toBeFocused();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(sockets).toBe(0);
});

test("explains missing authentication while preserving password privacy and IME entry", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Server origin").fill(FIXTURE_ORIGIN);
  const token = page.getByLabel("Access token", { exact: true });
  await composingKey(token, "Enter");
  await expect(
    page.getByRole("button", { name: "Connect", exact: true }),
  ).toBeVisible();
  await token.press("Enter");
  await expect(page.getByRole("alert")).toContainText(
    "Access token is required.",
  );
  await expect(token).toBeFocused();
  await expect(token).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByRole("complementary", { name: "Product navigation" }),
  ).toHaveCount(0);

  await token.fill(FIXTURE_TOKEN);
  await expect(token).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show access token" }).click();
  await expect(token).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide access token" }).click();
  await expect(token).toHaveAttribute("type", "password");
});

test("authenticates without opening a Session, starts a first workspace with the keyboard, and focuses the useful field when adding another", async ({
  page,
}) => {
  const sessionOpens = observeSent(page, "session/open");
  await page.goto("/");
  for (const label of ["Session id", "Profile id", "Server workspace"]) {
    await expect(page.getByLabel(label)).toHaveCount(0);
  }
  await authenticate(page);
  const chooser = page.getByRole("region", { name: "Add workspace" });
  await expect(
    chooser.getByRole("heading", { name: "Add workspace" }),
  ).toBeVisible();
  const navigation = page.getByRole("complementary", {
    name: "Product navigation",
  });
  await expect(navigation).toBeVisible();
  await expect(navigation.getByRole("treeitem")).toHaveCount(0);
  await expect(
    page.getByRole("navigation", { name: "Session views" }),
  ).toHaveCount(0);
  await expect(page.getByPlaceholder(COMPOSER_PLACEHOLDER)).toBeHidden();
  // Authentication alone opens no Session and shows no demo transcript; the
  // workspace path is the only identity the operator supplies.
  expect(sessionOpens()).toEqual([]);
  await expect(
    page.getByText("Ship octoscode-web", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Session id")).toHaveCount(0);
  await expect(page.getByLabel("Profile id")).toHaveCount(0);
  const path = page.getByLabel("Server workspace path");
  await expect(path).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Back to workspaces" }),
  ).toHaveCount(0);
  await submitWithEnter(path, "/workspace/onboarding-keyboard");
  const composer = page.getByPlaceholder(COMPOSER_PLACEHOLDER);
  await expect(composer).toBeVisible();
  await composer.fill("keep my draft");

  await page
    .getByRole("complementary", { name: "Product navigation" })
    .getByRole("button", { name: "Add workspace", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Add workspace" });
  await expect(dialog.getByLabel("Server workspace path")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(composer).toHaveValue("keep my draft");
});
