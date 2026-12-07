import { expect, test } from "@playwright/test";
import { submitWithEnter, FIXTURE_ORIGIN } from "./fixture-session";

test("validates the address without opening a socket and leaves focus on the correction", async ({
  page,
}) => {
  let sockets = 0;
  await page.goto("/");
  page.on("websocket", () => sockets++);
  const address = page.getByLabel("Server origin");
  await submitWithEnter(address, "not a server address");
  // prettier-ignore
  await expect(page.getByRole("alert")).toContainText("Enter a complete address",);
  await expect(address).toBeFocused();
  await expect(address).toHaveAttribute("aria-invalid", "true");
  expect(sockets).toBe(0);

  // prettier-ignore
  await submitWithEnter(address, `${FIXTURE_ORIGIN}?token=must-not-be-remembered`,);
  // prettier-ignore
  await expect(page.getByRole("alert")).toContainText("Enter your access token in its own field",);
  expect(sockets).toBe(0);
  await page.getByRole("button", { name: "Use this page" }).click();
  await expect(address).toHaveValue(new URL(page.url()).origin);
  await expect(address).toBeFocused();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(sockets).toBe(0);
});
