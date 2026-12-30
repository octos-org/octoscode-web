import { observeFrames } from "../e2e/turn-observers";
import { cwd, token, required, openWorkspace } from "./support/workspace";
import { COMPOSER_PLACEHOLDER } from "../e2e/fixture-session";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

/**
 * Two clients, one live session, against a REAL `octos serve`.
 *
 * A second UI Protocol connection opens the session this browser just created
 * and starts a turn that never finishes. Everything asserted here is the
 * browser's view of the occupied slot: the strip must report it as running
 * rather than claim the turn as ours, and a send that the server refuses must
 * keep the operator's text.
 */
const holderScript = fileURLToPath(
  new URL("./support/second-client.mjs", import.meta.url),
);
const corePort = required("OCTOSCODE_LIVE_CORE_PORT");

test("discloses the other client's turn instead of claiming it", async ({
  page,
}) => {
  let holder: ChildProcess | undefined;
  const frames = observeFrames(page);
  const limit = { timeout: 60_000 };
  const warm = "say ok";
  const queued = "my queued message";
  function waitForCompletion(prompt: string) {
    return expect
      .poll(() => {
        const start = frames
          .startParams()
          .findLast((p) => p.input?.[0]?.text === prompt);
        return (
          start &&
          frames
            .terminals()
            .some(
              (t) => t.turnId === start.turn_id && t.outcome === "completed",
            )
        );
      }, limit)
      .toBe(true);
  }
  try {
    await openWorkspace(page);

    const composer = page.getByPlaceholder(COMPOSER_PLACEHOLDER);
    await expect(composer).toBeEnabled({ timeout: 60_000 });

    // Prove the isolated provider works before introducing a second client.
    await composer.fill(warm);
    await page.getByRole("button", { name: "Send prompt" }).click();

    await waitForCompletion(warm);
    const sessionId = frames.calls("session/open").at(-1)?.params?.session_id;
    expect(sessionId, "the browser opened its owning Session").toBeTruthy();
    const mark = (what: string) =>
      console.log(`${new Date().toISOString().slice(11, 23)} [gate] ${what}`);
    mark(`browser session id: ${sessionId}`);

    const strip = page.getByRole("button", { name: "Session settings" });
    await expect(strip).toContainText("Ready", limit);
    // Baseline: nothing queued and nobody else in the session, so a later
    // assertion cannot pass on leftover state.
    await expect(page.getByText("1 queued")).toHaveCount(0);
    await expect(strip).not.toContainText("This session is running");

    // A SECOND client takes the session's only turn slot and holds it.
    const holderEnv = {
      ...process.env,
      PORT: corePort,
      TOKEN: token,
      WS_CWD: cwd,
    };
    holder = spawn(process.execPath, [holderScript, "hold", sessionId], {
      env: holderEnv,
      stdio: ["pipe", "pipe", "pipe"],
    });
    mark("holder spawned");
    let output = "";
    holder.stdout!.setEncoding("utf8").on("data", (chunk) => {
      output += chunk;
    });
    holder.stderr!.pipe(process.stderr, { end: false });

    // Do not assert until the other client's turn actually EXISTS: without
    // this the disclosure checks can pass against a stale screen before the
    // holder has started anything, which is a green test proving nothing.
    const held = () => /HOLDING turn ([0-9a-f-]{36})/.exec(output)?.[1];
    await expect.poll(held, limit).toBeTruthy();
    const occupyingTurnId = held();
    mark("other client is holding the turn");

    // 1. The broadcast identifies the live turn without naming its sender. Don't
    //    present the turn as this browser's own.
    await expect(strip).toContainText("This session is running", limit);
    await expect(strip).not.toContainText("Responding");

    // A competing native start must disclose the same occupying UUID through
    // the typed Core contract that the browser's refusal recovery consumes.
    const collision = await promisify(execFile)(
      process.execPath,
      [holderScript, "collide", sessionId],
      {
        env: holderEnv,
        timeout: 30_000,
      },
    );
    const refused = JSON.parse(collision.stdout.split("COLLIDE RESULT:\n")[1]!);
    expect(refused.error.data).toEqual({
      kind: "turn_in_progress",
      turn_id: occupyingTurnId,
    });

    // 2. A message typed while they hold the slot is QUEUED behind their
    //    turn, not dispatched into a refusal and not discarded. This is the
    //    behaviour the disclosure makes legible: you can see whose turn it is
    //    and still line yours up.
    await composer.fill(queued);
    // Tab explicitly queues behind the active turn, including when Enter steers.
    await composer.press("Tab");
    await expect(page.getByText("1 queued")).toBeVisible({ timeout: 30_000 });
    // Never the old failure copy: a busy session is not a rejected turn.
    await expect(page.getByText("Turn rejected")).toHaveCount(0);

    // Core cancels only this holder's turn and its tool process. Do not kill
    // host processes by command-name patterns to make a test finish.
    holder.stdin!.write("interrupt\n");
    await expect(page.getByText("1 queued")).toHaveCount(0, limit);
    await waitForCompletion(queued);
    mark("queued browser turn completed");
    await expect(strip).not.toContainText("This session is running", limit);
  } finally {
    holder?.kill("SIGTERM");
  }
});
