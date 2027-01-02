import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";
import { connect } from "../../e2e/fixture-session";

export function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for the live browser gate`);
  return value;
}

export const endpoint = `http://127.0.0.1:${process.env.OCTOSCODE_LIVE_WEB_PORT ?? "4174"}`;
export const token = required("OCTOSCODE_LIVE_TOKEN");
export const cwd = required("OCTOSCODE_LIVE_WORKSPACE");

const navigation = (page: Page) =>
  page.getByRole("complementary", { name: "Product navigation" });

export async function openWorkspace(page: Page) {
  await connect(page, "/", token, endpoint);
  const sidebar = navigation(page);
  await expect(sidebar).toBeVisible({ timeout: 30_000 });
  const add = page.getByRole("region", { name: "Add workspace" });
  const manual = page.getByRole("button", { name: "Enter path manually" });
  await expect(add.or(manual).first()).toBeVisible({ timeout: 30_000 });
  if (await manual.isVisible()) await manual.click();
  await expect(add).toBeVisible();
  await add.getByLabel("Server workspace path").fill(cwd);
  await add.getByRole("button", { name: "Start session" }).click();
  return sidebar;
}

/** Own one extra live Core connection, including the subprocess that holds it. */
export function occupyTurn(sessionId: string) {
  const script = fileURLToPath(new URL("./second-client.mjs", import.meta.url));
  const env = {
    ...process.env,
    PORT: required("OCTOSCODE_LIVE_CORE_PORT"),
    TOKEN: token,
    WS_CWD: cwd,
  };
  const holder = spawn(process.execPath, [script, "hold", sessionId], { env });
  let output = "";
  holder.stdout.setEncoding("utf8").on("data", (chunk) => {
    output += chunk;
  });
  holder.stderr.pipe(process.stderr, { end: false });
  return {
    held: () => /HOLDING turn ([0-9a-f-]{36})/.exec(output)?.[1],
    async collide() {
      const { stdout } = await promisify(execFile)(
        process.execPath,
        [script, "collide", sessionId],
        { env, timeout: 30000 },
      );
      return JSON.parse(stdout.split("COLLIDE RESULT:\n")[1]!);
    },
    interrupt: () => holder.stdin.write("interrupt\n"),
    close: () => holder.kill("SIGTERM"),
  };
}
