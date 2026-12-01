import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";

/** The mock fixture server the e2e project starts (apps/web/scripts/mock-ui-server.mjs). */
export const FIXTURE_ORIGIN = `http://127.0.0.1:${process.env.OCTOSCODE_E2E_FIXTURE_PORT ?? "50080"}`;
export const FIXTURE_PROTOCOL_SOCKET = `${FIXTURE_ORIGIN.replace("http:", "ws:")}/api/ui-protocol/ws**`;
/** The tab-scoped token the fixture accepts; not a real credential. */
export const FIXTURE_TOKEN = "tab-scoped-e2e-token";
export const COMPOSER_PLACEHOLDER =
  "Ask Octos to change, explain, or review code…";

/** The message box has the same accessible name in Chat and Code. */
export const messageBox = (page: Page) =>
  page.getByRole("textbox", { name: "Message Octos" });

/** Dispatch the keydown an IME owns while the candidate window is open. */
export function composingKey(field: Locator, key: string, code = key) {
  return field.dispatchEvent("keydown", { key, code, isComposing: true });
}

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
  await page.getByLabel("Server origin").fill(FIXTURE_ORIGIN);
  await page.getByLabel("Access token", { exact: true }).fill(FIXTURE_TOKEN);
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
  await expect(page.getByText(cwd, { exact: true })).toBeVisible();
  await expect(page.getByPlaceholder(COMPOSER_PLACEHOLDER)).toBeEnabled();
}

/** Submit the current connection form with Enter, retaining the page URL. */
export async function authenticate(
  page: Page,
  token = FIXTURE_TOKEN,
  origin = FIXTURE_ORIGIN,
) {
  await page.getByLabel("Server origin").fill(origin);
  const tokenField = page.getByLabel("Access token", { exact: true });
  await submitWithEnter(tokenField, token);
}

/** Submit the visible connection form with the Connect button. */
export async function submitConnection(
  page: Page,
  token: string,
  origin = FIXTURE_ORIGIN,
) {
  await page.getByLabel("Server origin").fill(origin);
  await page.getByLabel("Access token", { exact: true }).fill(token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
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

/** Connect using the Chinese form, preserving its translated accessible names. */
export async function connectZh(page: Page, token = FIXTURE_TOKEN, url = "/") {
  await page.goto(url);
  await page.getByLabel("服务器地址").fill(FIXTURE_ORIGIN);
  await page.getByLabel("访问令牌", { exact: true }).fill(token);
  await page.getByRole("button", { name: "连接", exact: true }).click();
}

export async function startChineseWorkspace(page: Page, cwd: string) {
  await connectZh(page);
  const path = page.getByLabel("服务器工作区路径");
  await path.fill(cwd);
  await path.press("Enter");
  const composer = page.getByRole("textbox", { name: "给 Octos 发消息" });
  await expect(composer).toBeVisible();
  return composer;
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
