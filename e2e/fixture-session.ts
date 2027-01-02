import { historyTurn } from "../test-fixtures/hydrate";
import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";

/** The mock fixture server the e2e project starts (apps/web/scripts/mock-ui-server.mjs). */
export const FIXTURE_ORIGIN = `http://127.0.0.1:${process.env.OCTOSCODE_E2E_FIXTURE_PORT ?? "50080"}`;
/** The tab-scoped token the fixture accepts; not a real credential. */
export const FIXTURE_TOKEN = "tab-scoped-e2e-token";
export const COMPOSER_PLACEHOLDER =
  "Ask Octos to change, explain, or review code…";

/** The message box has the same accessible name in Chat and Code. */
export const messageBox = (page: Page) =>
  page.getByRole("textbox", { name: "Message Octos" });

export async function submitWithEnter(field: Locator, text: string) {
  await field.fill(text);
  await field.press("Enter");
}

/**
 * Connect to the fixture and start a Session in `cwd` through the product's
 * own connect form and workspace chooser, every control activated with Enter.
 * Resolves once the started path is shown and the composer accepts input.
 */
export async function connectAndStartWorkspace(
  page: Page,
  cwd: string,
): Promise<void> {
  await page.goto("/");
  await connectionForm(page).address.fill(FIXTURE_ORIGIN);
  await connectionForm(page).token.fill(FIXTURE_TOKEN);
  await page
    .getByRole("button", { name: "Connect", exact: true })
    .press("Enter");
  const chooser = page.getByRole("region", {
    name: /Choose a workspace|Add workspace/,
  });
  await expect(chooser).toBeVisible();
  const addWorkspace = chooser.getByRole("button", { name: "Add workspace" });
  if (await addWorkspace.isVisible()) await addWorkspace.press("Enter");
  const add = page.getByRole("region", { name: "Add workspace" });
  await add.getByLabel("Server workspace path").fill(cwd);
  await add
    .getByRole("button", { name: /^(Add & Start|Start session)$/ })
    .press("Enter");
  await expectActiveWorkspace(page, cwd);
  await expect(page.getByPlaceholder(COMPOSER_PLACEHOLDER)).toBeEnabled();
}

/** The full path is on the active title, even when folder names coincide. */
export async function expectActiveWorkspace(page: Page, cwd: string) {
  const active = page.locator(".workspace-title");
  await expect(active).toBeVisible({ timeout: 30000 });
  await expect(active).toHaveAttribute("title", cwd, { timeout: 30000 });
}

/** Locators shared across sign-in, pairing, handoff and disconnect. */
export function connectionForm(page: Page) {
  return {
    address: page.getByLabel("Server origin"),
    token: page.getByLabel("Access token", { exact: true }),
    connect: page.getByRole("button", { name: "Connect", exact: true }),
    heading: page.getByRole("heading", { name: "Connect to Octos" }),
  };
}

/** Submit the current connection form with Enter, retaining the page URL. */
export async function authenticate(
  page: Page,
  token = FIXTURE_TOKEN,
  origin = FIXTURE_ORIGIN,
) {
  const form = connectionForm(page);
  await form.address.fill(origin);
  await submitWithEnter(form.token, token);
}

/** Submit the visible connection form with the Connect button. */
export async function submitConnection(
  page: Page,
  token: string,
  origin = FIXTURE_ORIGIN,
) {
  const form = connectionForm(page);
  await form.address.fill(origin);
  await form.token.fill(token);
  await form.connect.click();
}

/** Opens `url` and connects from the connect form with `token`. */
export async function connect(
  page: Page,
  url = "/",
  token = FIXTURE_TOKEN,
  origin = FIXTURE_ORIGIN,
) {
  await page.goto(url);
  await submitConnection(page, token, origin);
}

/**
 * A phone cannot use either device's localhost link. Serve the browser bundle
 * at a named secure origin while keeping all requests inside this test shard.
 */
export async function handoffOrigins(page: Page, base: string) {
  const site = "https://web.test";
  const core = "https://core.test";
  const sent: { method?: string; params?: unknown }[] = [];
  await page.route(site + "/**", async (route) => {
    const url = new URL(route.request().url());
    const response = await page.request.get(
      new URL(base).origin + url.pathname + url.search,
    );
    await route.fulfill({ response });
  });
  await page.routeWebSocket("wss://core.test/**", (client) => {
    const url = new URL(client.url());
    const remote = new WebSocket(
      FIXTURE_ORIGIN.replace("http:", "ws:") + url.pathname + url.search,
    );
    const queue: string[] = [];
    remote.onopen = () => {
      for (const message of queue) remote.send(message);
      queue.length = 0;
    };
    client.onMessage((data) => {
      if (typeof data !== "string")
        throw new Error("Expected a JSON-RPC text frame");
      sent.push(JSON.parse(data));
      if (remote.readyState === WebSocket.CONNECTING) queue.push(data);
      else remote.send(data);
    });
    remote.onmessage = ({ data }) => client.send(data);
    remote.onclose = () => void client.close();
    client.onClose(() => remote.close());
    page.once("close", () => remote.close());
  });
  return {
    site,
    core,
    messages: (method: string) =>
      sent
        .filter((frame) => frame.method === method)
        .map((frame) => frame.params),
  };
}

/** Opens a saved conversation link: connect, then Open conversation. */
export async function openLink(
  page: Page,
  url: string,
  token = FIXTURE_TOKEN,
): Promise<void> {
  await connect(page, url, token);
  await page
    .getByRole("button", { name: "Open conversation", exact: true })
    .click();
  await expect(messageBox(page)).toBeVisible({ timeout: 15_000 });
}

/**
 * Connect with `token` and start a Session by typing `cwd` into the workspace
 * path (past the folder browser, for tokens that advertise it), Enter for each
 * step. Resolves once the composer accepts input.
 */
export async function startSession(
  page: Page,
  cwd: string,
  token = FIXTURE_TOKEN,
  origin = FIXTURE_ORIGIN,
): Promise<void> {
  await page.goto("/");
  await authenticate(page, token, origin);
  const manual = page.getByRole("button", { name: "Enter path manually" });
  const path = page.getByLabel("Server workspace path");
  // N83: a browser that already used folders lists them first.
  const recent = page.getByRole("region", { name: "Choose a workspace" });
  await expect(manual.or(path).or(recent).first()).toBeVisible();
  if (await recent.isVisible())
    await recent.getByRole("button", { name: "Add workspace" }).click();
  await expect(manual.or(path).first()).toBeVisible();
  if (await manual.isVisible()) await manual.click();
  await submitWithEnter(path, cwd);
  await expect(messageBox(page)).toBeEnabled();
}

/**
 * A `/srv/work` folder owned by this test run. The fixture keeps Sessions and
 * staged peers for the whole process, so a retry or `--repeat-each` run in a
 * fixed folder also matches the rows an earlier run left behind (T-0435).
 */
export function runFolder(name: string): string {
  const { retry, repeatEachIndex } = test.info();
  return `/srv/work/${name}-run${repeatEachIndex}-${retry}`;
}

/** The session panel's toggle; its name carries the panel's counts. */
export const sessionPanelToggle = (page: Page) =>
  page.getByRole("button", { name: /^Session panel/ });

/** The open Session's id, read from the `?s=` reference in the address. */
export async function openSessionId(page: Page): Promise<string> {
  let reference: string | null = null;
  await expect
    .poll(() => (reference = new URL(page.url()).searchParams.get("s")))
    .not.toBeNull();
  return (JSON.parse(reference!) as string[])[2]!;
}

/** Deliver the same file event the browser receives from send_file. */
export async function deliverFile(
  request: APIRequestContext,
  sessionId: string,
  name: string,
  options: {
    body?: string | Buffer | undefined;
    caption?: string;
    valid?: "1";
    oversized?: "1";
    failread?: "1";
  } = {},
) {
  const { body, ...flags } = options;
  const query = new URLSearchParams({ session_id: sessionId, name, ...flags });
  const response = await request.post(
    `${FIXTURE_ORIGIN}/__test__/deliver-file?${query}`,
    body === undefined ? {} : { data: body },
  );
  await expect(response).toBeOK();
}

/**
 * Deliver `name` to the Session the way Core's send_file does and open its
 * preview. `body` is the file; without one the fixture writes a sample.
 */
export async function previewDelivery(
  page: Page,
  sessionId: string,
  name: string,
  { body, oversized }: { body?: Buffer; oversized?: boolean } = {},
) {
  await deliverFile(page.request, sessionId, name, {
    ...(oversized ? { oversized: "1" } : { valid: "1" }),
    body,
  });
  return openAttachmentPreview(page, name);
}

export async function openAttachmentPreview(page: Page, name: string) {
  const item = page.locator(`[data-attachment="${name}"]`);
  await expect(item).toBeVisible();
  await item
    .getByRole("button", { name: `Preview ${name}`, exact: true })
    .click();
  const preview = item
    .locator(".artifact-preview, [data-artifact-kind]")
    .last();
  await expect(preview).toBeVisible();
  return { item, preview };
}

/** Pairs of messages with stable IDs for switching and restoring long conversations. */
export function readingHistory(length: number) {
  const wideText = "LongUnbrokenCode".repeat(80);
  const final = [
    "## Final history entry",
    "",
    `[safe link](https://example.com/) [unsafe link](javascript:alert(1))`,
    "![inert remote image](https://example.invalid/leak.png)",
    "<script>window.readingAuditExecuted = true</script>",
    "",
    "| Header | Header | Header | Header |",
    "| --- | --- | --- | --- |",
    `| ${wideText} | next | third | last |`,
    "",
    "```text",
    wideText,
    "```",
  ].join("\n");
  const line = (seq: number) =>
    "History " +
    seq +
    ": " +
    "A stable paragraph for sustained reading. ".repeat(4);
  const dialogue = Array.from({ length }, (_, index) => {
    const seq = 2 * index + 1;
    const response = index === length - 1 ? final : line(seq + 1);
    return historyTurn("history-" + index, line(seq), response, seq);
  });
  return {
    messages: dialogue.flatMap((x) => x.messages),
    turns: dialogue.map((x) => x.turn),
  };
}

export const TAB_KEY = "octoscode-web.tab-connection.v3";
export function sentTurnIds(page: Page) {
  return page.evaluate(
    (key) =>
      JSON.parse(sessionStorage[key]).sentTurns.map(
        (turn: { turnId: string }) => turn.turnId,
      ),
    TAB_KEY,
  );
}

/** Dispatch a single paste, with either raw text or a one-pixel GIF. */
export function pasteClipboard(
  field: Locator,
  content: string | { red: number },
) {
  return field.evaluate((element, input) => {
    const data = new DataTransfer();
    if (typeof input === "string") data.setData("text", input);
    else {
      const bytes = Uint8Array.from(
        atob("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="),
        (c) => c.charCodeAt(0),
      );
      bytes[16] = input.red;
      data.items.add(new File([bytes], "image.gif", { type: "image/gif" }));
    }
    element.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, clipboardData: data }),
    );
  }, content);
}
