import { expect, test } from "@playwright/test";
import { messageBox, connect, sessionPanelToggle } from "./fixture-session";
import { interceptRequests } from "./wire";
import { observeSent } from "./turn-observers";

test("a cold hydrate failure stays honest and Start retries without a phantom record", async ({
  page,
}) => {
  const opens = observeSent(page, "session/open");
  let failFirstHydrate = true;
  await interceptRequests(page, undefined, (frame, request) => {
    if (request?.method === "session/hydrate" && failFirstHydrate) {
      failFirstHydrate = false;
      delete frame.result;
      frame.error = {
        code: -32603,
        message: "response_bytes_limit",
        data: { retryable: false },
      };
    }
  });
  await connect(page);
  const path = page.getByLabel("Server workspace path");
  await path.fill("/workspace/diff-review");
  const startButton = page.getByRole("button", { name: "Start session" });
  await startButton.click();
  await expect(
    page.getByText("response_bytes_limit", { exact: true }),
  ).toBeVisible();
  await expect(startButton).toBeEnabled();
  await expect(messageBox(page)).toHaveCount(0);
  await expect(page.locator('[role="treeitem"][data-session-id]')).toHaveCount(
    0,
  );
  await expect(sessionPanelToggle(page)).toHaveCount(0);

  await startButton.click();
  await expect(messageBox(page)).toBeEnabled();
  await expect(
    page.getByText("response_bytes_limit", { exact: true }),
  ).toHaveCount(0);
  const sessions = opens().map((params) => params.session_id);
  expect(sessions).toHaveLength(2);
  // Open already succeeded before hydrate failed. Retry that server Session
  // instead of creating an abandoned Session for every recovery attempt.
  expect(sessions[0]).toBe(sessions[1]);
  await expect(page.locator('[role="treeitem"][data-session-id]')).toHaveCount(
    1,
  );
});
