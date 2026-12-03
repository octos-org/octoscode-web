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
