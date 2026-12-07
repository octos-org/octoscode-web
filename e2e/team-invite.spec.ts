import { expect, test, type Page } from "@playwright/test";
import { authenticate, messageBox, startSession } from "./fixture-session";
// N175: team invitation acceptance, seat chip and reviewer read-only gating
// against the candidate wire contract. Core implementation: T-1147.
const METHODS = ["team/invitation/preview", "team/invitation/accept"];
const FEATURE = "team.workspaces.v1";
// prettier-ignore
function teamRoute(page: Page, opts: { preview?: object; seat?: string; advertise?: boolean } = {}) {
  return page.routeWebSocket(/\/api\/ui-protocol\/ws/, (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((message) => {
      const frame = JSON.parse(String(message));
      const answer = frame.method === METHODS[0]
        ? (opts.preview ?? { state: "open", workspace_label: "Reports", seat: "editor", expires_at: "2027-01-01T00:00:00Z" })
        : frame.method === METHODS[1]
          ? { membership_id: "m1", workspace_id: "w1", workspace_label: "Reports", seat: "editor" }
          : undefined;
      if (answer) return socket.send(JSON.stringify({ jsonrpc: "2.0", id: frame.id, result: answer }));
      server.send(message);
    });
    server.onMessage((message) => {
      const frame = JSON.parse(String(message));
      const caps = frame.result?.capabilities?.supported_methods ? frame.result.capabilities
        : frame.result?.opened?.capabilities?.supported_methods ? frame.result.opened.capabilities
        : frame.result?.supported_methods ? frame.result : null;
      if (opts.advertise !== false && caps) {
        caps.supported_methods = [...new Set([...caps.supported_methods, ...METHODS])];
        caps.supported_features = [...new Set([...(caps.supported_features ?? []), FEATURE])];
      }
      if (opts.seat && frame.result?.opened) frame.result.opened.seat = opts.seat;
      socket.send(JSON.stringify(frame));
    });
  });
}
// prettier-ignore
const dialog = (page: Page) => page.getByRole("dialog", { name: "Team invitation" });
// prettier-ignore
test("invitation link is stripped, previewed, and accepted", async ({ page }) => {
  await teamRoute(page, {});
  await page.goto("/?invite=tk-secret-1");
  await expect(page).not.toHaveURL(/invite=/);
  await authenticate(page);
  await expect(dialog(page)).toContainText("Join Reports as editor?");
  await expect(dialog(page)).toContainText("expires");
  await dialog(page).getByRole("button", { name: "Accept invitation" }).click();
  await expect(dialog(page)).not.toBeVisible();
});
// prettier-ignore
test("forwarded, expired, revoked and used invitations cannot be accepted", async ({ page }) => {
  for (const [state, message] of [
    ["wrong_account", "sent to a different account"], ["expired", "has expired"],
    ["revoked", "revoked by the owner"], ["accepted", "already belong"],
  ] as const) {
    const other = await page.context().newPage();
    await teamRoute(other, { preview: { state } });
    await other.goto("/?invite=tk-x");
    await authenticate(other);
    await expect(dialog(other)).toContainText(message);
    await expect(dialog(other).getByRole("button", { name: "Accept invitation" })).toHaveCount(0);
    await other.close();
  }
});
// prettier-ignore
test("a server without the team feature shows no team surface", async ({ page }) => {
  await teamRoute(page, { advertise: false });
  await page.goto("/?invite=tk-old");
  await authenticate(page);
  await expect(dialog(page)).toContainText("does not support team workspaces");
  await expect(dialog(page).getByRole("button", { name: "Accept invitation" })).toHaveCount(0);
});
// prettier-ignore
test("reviewer seat: chip, read-only composer; editor seat keeps it live", async ({ page }) => {
  await teamRoute(page, { seat: "reviewer" });
  await page.goto("/");
  await authenticate(page);
  const manual = page.getByRole("button", { name: "Enter path manually" });
  const path = page.getByLabel("Server workspace path");
  await expect(manual.or(path).first()).toBeVisible();
  if (await manual.isVisible()) await manual.click();
  await path.fill("/workspace/reports");
  await path.press("Enter");
  await expect(page.locator(".team-seat-chip")).toHaveText("Reviewer seat");
  await expect(page.getByText("read-only reviewer seat in this workspace")).toBeVisible();
  await expect(messageBox(page)).toHaveCount(0);
  const other = await page.context().browser()!.newContext();
  const editor = await other.newPage();
  await teamRoute(editor, { seat: "editor" });
  await startSession(editor, "/workspace/reports");
  await expect(editor.locator(".team-seat-chip")).toHaveText("Editor seat");
  await expect(messageBox(editor)).toBeEnabled();
  await other.close();
});
