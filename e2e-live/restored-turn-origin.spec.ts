import { OctosUiClient } from "../packages/client/src/client.ts";
import { token, openWorkspace, required } from "./support/workspace";
import { COMPOSER_PLACEHOLDER } from "../e2e/fixture-session";
import { expect, test, type Page } from "@playwright/test";

// Run against a real Core containing #2882 and a slow streaming provider
// (the durability harness recognizes this prompt). No mocked OUP responses.
const prompt = (marker: string) =>
  `Durability probe. Keep counting slowly from 1 to 300, then reply with the exact marker ${marker} and nothing else. Use no tools.`;

async function openSession(page: Page) {
  await openWorkspace(page);
  await expect(page.getByPlaceholder(COMPOSER_PLACEHOLDER)).toBeEnabled({
    timeout: 60_000,
  });
}

function observe(page: Page) {
  const starts: string[] = [];
  let scope: { session_id: string; profile_id: string; cwd: string };
  page.on("websocket", (socket) => {
    socket.on("framesent", ({ payload }) => {
      const frame = JSON.parse(String(payload));
      if (frame.method === "turn/start") starts.push(frame.params.turn_id);
    });
    socket.on("framereceived", ({ payload }) => {
      const frame = JSON.parse(String(payload));
      const opened = frame.result?.opened;
      if (
        opened?.session_id &&
        opened?.active_profile_id &&
        opened?.workspace_root
      )
        scope = {
          session_id: opened.session_id,
          profile_id: opened.active_profile_id,
          cwd: opened.workspace_root,
        };
    });
  });
  return { starts, scope: () => scope };
}

const stop = (page: Page) =>
  page.getByRole("button", { name: "Stop", exact: true });
const strip = (page: Page) =>
  page.getByRole("button", { name: "Session settings" });

test("reload recognizes this tab's running turn without sending it again", async ({
  page,
}) => {
  const observed = observe(page);
  await openSession(page);
  const marker = `OWN_RELOAD_${Date.now()}`;
  await page.getByPlaceholder(COMPOSER_PLACEHOLDER).fill(prompt(marker));
  await page.getByRole("button", { name: "Send prompt" }).click();
  await expect(stop(page)).toBeEnabled({ timeout: 30_000 });
  await page.reload();
  await expect(
    page.locator(".entry-user").filter({ hasText: marker }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(stop(page)).toBeEnabled({ timeout: 30_000 });
  await expect(strip(page)).not.toContainText("Another client");
  await expect(strip(page)).toHaveAttribute("data-state", "responding");
  await expect(strip(page)).toContainText(/Responding|Writing…|Thinking…/);
  await expect(page.getByPlaceholder(COMPOSER_PLACEHOLDER)).toBeEnabled();
  await page
    .getByPlaceholder(COMPOSER_PLACEHOLDER)
    .fill("Continue counting slowly.");
  await expect(
    page.getByRole("button", { name: "Steer prompt", exact: true }),
  ).toBeEnabled();
  await page.getByPlaceholder(COMPOSER_PLACEHOLDER).fill("");
  expect(observed.starts).toHaveLength(1);
  await stop(page).click();
  await expect(stop(page)).toHaveCount(0, { timeout: 30_000 });
  expect(observed.starts).toHaveLength(1);
});

test("a turn from a second connection stays observable and interruptible after reload", async ({
  page,
}) => {
  const observed = observe(page);
  await openSession(page);
  const other = new OctosUiClient({
    endpoint: required("OCTOSCODE_LIVE_PROXY_TARGET"),
    token,
    features: ["session.workspace_cwd.v1", "state.session_hydrate.v1"],
  });
  try {
    await other.connect();
    const scope = observed.scope();
    expect(scope?.session_id).toBeTruthy();
    await other.openSession({
      session_id: scope.session_id,
      profile_id: scope.profile_id,
      cwd: scope.cwd,
    });
    await other.startTurn({
      session_id: scope.session_id,
      turn_id: crypto.randomUUID(),
      input: [{ kind: "text", text: prompt(`OTHER_${Date.now()}`) }],
    });
    await expect(strip(page)).toContainText("This session is running", {
      timeout: 30_000,
    });
    await page.reload();
    await expect(strip(page)).toContainText("This session is running", {
      timeout: 30_000,
    });
    await expect(stop(page)).toBeEnabled();
    await stop(page).click();
    await expect(stop(page)).toHaveCount(0, { timeout: 30_000 });
    expect(observed.starts).toHaveLength(0);
  } finally {
    other.disconnect();
  }
});
