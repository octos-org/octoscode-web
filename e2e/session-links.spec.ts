import { interceptRequests } from "./wire";
import { expect, test } from "@playwright/test";
import { messageBox, connect } from "./fixture-session";
import { observeFrames } from "./turn-observers";

const SAVED_REFERENCE = [
  "/workspace/saved-link",
  "_main",
  "_main:api:web-saved-link",
] as const;

test("remote control refuses a pasted conversation link with a different workspace before loading history", async ({
  page,
}) => {
  const wire = observeFrames(page);
  await interceptRequests(page, undefined, (reply, request) => {
    if (request?.method === "session/open" && reply.result?.opened)
      reply.result.opened.workspace_root = "/workspace/unrelated";
  });
  await connect(page, "/?view=remote");
  const link = new URL(page.url());
  link.searchParams.set("s", JSON.stringify(SAVED_REFERENCE));
  await page.getByText("Open a conversation link", { exact: true }).click();
  await page.getByLabel("Conversation link", { exact: true }).fill(link.href);
  await page.getByRole("button", { name: /^Open$/ }).click();
  const panel = page.getByRole("region", { name: "Open saved conversation" });
  await panel
    .getByRole("button", { name: "Open conversation", exact: true })
    .click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(messageBox(page)).toHaveCount(0);
  expect(wire.calls("session/open")).toHaveLength(1);
  expect(wire.calls("session/hydrate")).toHaveLength(0);
  expect(new URL(page.url()).searchParams.get("s")).toBe(
    JSON.stringify(SAVED_REFERENCE),
  );
});

test("opens a public HTML share without sending the recipient's session cookie", async ({
  page,
  context,
  baseURL,
}) => {
  const token = "A".repeat(43);
  await context.addCookies([
    { name: "session", value: "private-fixture", url: baseURL! },
  ]);
  let revoked = false;
  let headers: Record<string, string> | undefined;
  await page.route("**/api/shared/read", async (route) => {
    headers = await route.request().allHeaders();
    expect(route.request().postDataJSON()).toEqual({ token });
    if (revoked) return route.fulfill({ status: 404 });
    await route.fulfill({
      json: {
        kind: "artifact",
        filename: "report.html",
        media_type: "text/html",
        content_base64: Buffer.from("<h1>Quarterly report</h1>").toString(
          "base64",
        ),
      },
    });
  });
  await page.goto("/share/#" + token);
  await expect(
    page
      .frameLocator("iframe")
      .getByRole("heading", { name: "Quarterly report" }),
  ).toBeVisible();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "");
  expect(headers?.cookie).toBeUndefined();
  expect(headers?.authorization).toBeUndefined();
  expect(new URL(page.url()).hash).toBe("");
  revoked = true;
  await page.goto("/share/#" + token);
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.getByText("This share is unavailable.")).toBeVisible();
});
