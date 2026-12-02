import { expect, test, type WebSocketRoute } from "@playwright/test";
import { messageBox, connect } from "./fixture-session";
import { interceptRequests } from "./wire";

// T-0177: a launch whose socket closes used to show its error for half a
// second, until the automatic reconnect erased it. Each case holds the error
// for six seconds, longer than any reconnect here takes.
const PERMISSION =
  "This account can't open the Profile for this folder. Choose another folder, or ask the server admin for access and try again.";
const SETTLE_MS = 6_000;

test("a 1008 launch explains the Profile and keeps the login across the reconnect", async ({
  page,
}) => {
  const workspace = `/workspace/close-1008-${Date.now()}`;
  const sockets = new Set<WebSocketRoute>();
  let refuseNextOpen = true;
  await interceptRequests(page, (frame, socket) => {
    sockets.add(socket);
    if (frame.method !== "session/open" || !refuseNextOpen) return;
    refuseNextOpen = false;
    socket.close({ code: 1008, reason: "auth_expired" });
    return true;
  });
  await connect(page);
  await page.getByLabel("Server workspace path").fill(workspace);
  const start = page.getByRole("button", { name: "Start session" });
  await start.click();

  const alert = page.getByRole("alert");
  await expect(alert).toHaveText(PERMISSION);
  await page.waitForTimeout(SETTLE_MS);
  // One alert, not two: the sidebar's copy would offer a Retry that cannot
  // retry a launch.
  await expect(alert).toHaveText(PERMISSION);
  await expect(page.getByLabel("Server workspace path")).toHaveValue(workspace);
  await expect(start).toBeEnabled();
  await expect(page.getByLabel("Access token", { exact: true })).toHaveCount(0);
  expect(sockets.size).toBe(2);

  // The token survived: the same button retries, and success clears the error.
  await start.click();
  const composer = messageBox(page);
  await expect(composer).toBeEnabled();
  await expect(alert).toHaveCount(0);
  expect(sockets.size).toBe(2);

  // A new Session failing the same way from inside the open one keeps both
  // the error and the open Session; the sidebar is the surface left to say it.
  const selected = page.locator('[role="treeitem"][aria-current="page"]');
  const openSession = await selected.getAttribute("data-session-id");
  refuseNextOpen = true;
  await page
    .getByRole("button", { name: "New session", exact: true })
    .first()
    .click();
  await expect(alert.first()).toContainText(PERMISSION);
  await page.waitForTimeout(SETTLE_MS);
  await expect(alert.first()).toContainText(PERMISSION);
  await expect(composer).toBeEnabled();
  await expect(selected).toHaveAttribute("data-session-id", openSession!);
  expect(sockets.size).toBe(3);
});
