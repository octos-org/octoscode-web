import { expect, test } from "@playwright/test";
import { startSession } from "./fixture-session";
import { openSettings } from "./sessions";
import { sendResult } from "./wire";

test("saves and revokes a workspace-scoped IM subscription", async ({
  page,
}) => {
  let row = {};
  const writes: { subscription: unknown }[] = [];
  await page.routeWebSocket("**/api/ui-protocol/ws**", (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((message) => {
      const { method, params, id } = JSON.parse(String(message));
      if (method === "catalog/bootstrap")
        return sendResult(socket, id, { sessions: [row] });
      if (method !== "notification/get" && method !== "notification/set")
        return server.send(message);
      if (method === "notification/set") writes.push(params);
      sendResult(socket, id, {
        revision: String(writes.length),
        subscription: writes.at(-1)?.subscription ?? null,
        destinations: [
          { id: "dest", platform: "telegram", label: "Telegram …38" },
        ],
        deliveries: [],
      });
    });
    server.onMessage((message) => {
      const frame = JSON.parse(String(message));
      const caps =
        frame.result?.capabilities ?? frame.result?.opened?.capabilities;
      caps?.supported_methods.push(
        "catalog/bootstrap",
        "notification/get",
        "notification/set",
      );
      const opened = frame.result?.opened;
      if (opened)
        row = {
          session_id: opened.session_id,
          profile_id: opened.active_profile_id,
          workspace: { canonical_path: opened.workspace_root },
          session_ref: "opaque-ref",
        };
      socket.send(JSON.stringify(frame));
    });
  });
  await startSession(page, "/workspace/notify");
  await openSettings(page);
  const summary = page.getByText("Conversation IM notifications");
  await summary.press("Enter");
  const notify = page.getByLabel("Notify me");
  await expect(notify).toHaveValue("off");
  await notify.selectOption("attention");
  await page.getByLabel("IM destination").selectOption("dest");
  const save = summary
    .locator("..")
    .getByRole("button", { name: "Save", exact: true });
  await save.press("Enter");
  await expect.poll(() => writes.length).toBe(1);
  await notify.selectOption("off");
  await save.press("Enter");
  await expect.poll(() => writes.length).toBe(2);
  const scope = {
    profile_id: "_main",
    source: { kind: "session", id: "opaque-ref" },
  };
  const saved = {
    destination_id: "dest",
    events: ["approval_requested", "turn_failed"],
  };
  expect(writes).toEqual([
    { ...scope, revision: "0", subscription: saved },
    { ...scope, revision: "1", subscription: null },
  ]);
});
