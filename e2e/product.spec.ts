import {
  submitWithEnter,
  connect,
  connectAndStartWorkspace,
  COMPOSER_PLACEHOLDER,
} from "./fixture-session";
import { postFixture } from "./fixture-controls";
import { expect, test, type Page } from "@playwright/test";
import { productNavigation, sendPrompt } from "./sessions";
import { observeSent } from "./turn-observers";
import { axeViolations } from "./axe";

const DEFAULT_WORKSPACE = "/workspace/octoscode-web";

async function openFirstRunSetup(page: Page) {
  await connect(page);
  // prettier-ignore
  await submitWithEnter(page.getByLabel("Server workspace path"), "/srv/work/no-profile",);
  return page.getByRole("dialog", { name: "Set up your coding assistant" });
}

test("recovers the durable session after disconnect and lossy replay", async ({
  page,
  request,
}) => {
  const opens = observeSent(page, "session/open");
  const hydrates = observeSent(page, "session/hydrate");
  const starts = observeSent(page, "turn/start");
  await connectAndStartWorkspace(page, DEFAULT_WORKSPACE);
  const prompt =
    "Persist this exact fixture turn across disconnect and lossy replay";
  await sendPrompt(page, prompt);
  // prettier-ignore
  const transcript = page.getByText("Completed with pnpm check and all tests passing.",);
  const shownOnce = async () => {
    await expect(transcript).toHaveCount(1);
    await expect(
      page
        .getByRole("region", { name: "Conversation", exact: true })
        .getByText(prompt, { exact: true }),
    ).toHaveCount(1);
    expect(starts()).toHaveLength(1);
  };
  await shownOnce();

  const opensBeforeDisconnect = opens().length;
  await postFixture(request, "disconnect");
  await expect
    .poll(() => opens().length, { timeout: 10_000 })
    .toBeGreaterThan(opensBeforeDisconnect);
  await shownOnce();

  const hydratesBeforeLossy = hydrates().length;
  await postFixture(request, "replay-lossy");
  await expect
    .poll(() => hydrates().length, { timeout: 10_000 })
    .toBeGreaterThan(hydratesBeforeLossy);
  await shownOnce();

  // A turn sent after the reconnect is still recorded as this tab's, so a
  // refresh does not present it as another client's (T-0612).
  await sendPrompt(page, "Sent after the reconnect");
  await expect.poll(() => starts().length).toBe(2);
  const sent = await page.evaluate(() =>
    JSON.parse(sessionStorage["octoscode-web.tab-connection.v3"]).sentTurns.map(
      (turn: { turnId: string }) => turn.turnId,
    ),
  );
  expect(sent).toContain(starts()[1]!.turn_id);
});

test("onboards an empty solo server from workspace creation", async ({
  page,
}) => {
  const openedSessions = observeSent(page, "session/open");
  const providerTests = observeSent(page, "profile/llm/test");
  await page.emulateMedia({ colorScheme: "light" });
  const onboarding = await openFirstRunSetup(page);
  await expect(onboarding).toBeVisible();
  // prettier-ignore
  await expect(onboarding.getByRole("radio", { name: /DeepSeek 深度求索/ }),).toBeChecked();
  // prettier-ignore
  await expect(onboarding.locator('select[name="model"]')).toHaveValue("deepseek-chat",);
  await expect(onboarding.getByLabel("Profile ID")).toBeHidden();
  await expect(onboarding.getByText("Route", { exact: true })).toHaveCount(0);
  await onboarding.getByRole("button", { name: "Continue" }).click();
  // prettier-ignore
  expect(await axeViolations(page, 'section[role="dialog"]', [ "wcag2a", "wcag2aa", "wcag22aa", ]),).toEqual([]);

  // N16/T-0776: step 2 tells a first-time user where the key comes from
  // (official page, <=3 steps) and which address is used without editing.
  await expect(onboarding.getByText("Where to get the key")).toBeVisible();
  await expect(
    onboarding.getByRole("link", {
      name: "platform.deepseek.com/api_keys",
    }),
  ).toHaveAttribute("href", "https://platform.deepseek.com/api_keys");
  // prettier-ignore
  await expect(onboarding.getByText(/Open the key page and sign in.*Paste it below/),).toBeVisible();
  // prettier-ignore
  await expect(onboarding.getByText(/Default address: https:\/\/api\.deepseek\.com\/v1/),).toBeVisible();
  const apiKey = onboarding.getByLabel("API key");

  const save = onboarding.getByRole("button", { name: "Test, save & open" });

  // T-0781: paste trims padding whitespace, and the key shows on demand.
  await expect(apiKey).toHaveAttribute("type", "password");
  await apiKey.evaluate((element, text) => {
    const data = new DataTransfer();
    data.setData("text", text);
    element.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
    );
  }, "  sk-rejected-secret  ");
  await expect(apiKey).toHaveValue("sk-rejected-secret");
  await onboarding.getByRole("button", { name: "Show" }).click();
  await expect(apiKey).toHaveAttribute("type", "text");
  await onboarding.getByRole("button", { name: "Hide" }).click();
  await expect(apiKey).toHaveAttribute("type", "password");

  // An unmatched rejection stays raw — no invented guidance (fail-open).
  await save.click();
  const providerError = onboarding.locator('[role="alert"]');
  // prettier-ignore
  await expect(providerError).toContainText("Provider rejected the supplied credential",);
  await expect(providerError).not.toContainText("sk-rejected-secret");
  await expect(onboarding).toContainText("saved as profile");
  await expect(onboarding).not.toContainText("exists. A retry");

  // The three classified Core failures map to a next step in user language,
  // with the raw error folded into Technical details — never dropped.
  await apiKey.fill("sk-auth-401-secret");
  await save.click();
  await expect(providerError).toContainText("The key was rejected");
  await expect(providerError.getByText(/authentication failed/)).toBeHidden();
  await providerError.locator("details").locator("summary").click();
  await expect(providerError.getByText(/authentication failed/)).toBeVisible();
  await apiKey.fill("sk-quota-402-secret");
  await save.click();
  await expect(providerError).toContainText("no balance or no active plan");
  await apiKey.fill("sk-network-secret");
  await save.click();
  await expect(providerError).toContainText("could not be reached");

  // Ultra-conservative recognition: a distinctive prefix hints without
  // auto-selecting; a generic sk-… stays silent.
  await apiKey.fill("sk-ant-example1234567890");
  // prettier-ignore
  await expect(onboarding.getByText(/looks like a key from Anthropic/),).toBeVisible();
  await expect(
    onboarding.getByRole("radio", { name: /DeepSeek 深度求索/ }),
  ).toHaveCount(0); // step 2: provider unchanged, hint only
  await apiKey.fill("sk-rejected-secret");

  // The retry goes to a custom endpoint, which may need no key (T-0676); the
  // official route still requires one. The server gets the keyless probe.
  await apiKey.fill("");
  await expect(save).toBeDisabled();
  await onboarding
    .getByLabel("Use a custom OpenAI-compatible endpoint")
    .check();
  await onboarding
    .getByLabel("Custom OpenAI-compatible base URL")
    .fill("http://127.0.0.1:11434/v1");
  await expect(onboarding.getByLabel("API key (optional)")).toHaveValue("");
  await save.click();
  // prettier-ignore
  await expect(page.getByText("/srv/work/no-profile", { exact: true }),).toBeVisible();
  await expect(onboarding).toBeHidden();
  // A newly created Session must not inherit the static demo transcript.
  await expect(page.getByPlaceholder(COMPOSER_PLACEHOLDER)).toBeEnabled();
  // prettier-ignore
  await expect(productNavigation(page).locator('[role="treeitem"][data-session-id]'),).toHaveCount(1);
  expect(openedSessions()).toHaveLength(1);
  // prettier-ignore
  expect(openedSessions()[0]!.session_id).toMatch(/^coding-2:api:web-[0-9a-f-]{36}$/i,);
  expect(providerTests().at(-1)).toMatchObject({
    api_key: "octoscode-web-keyless-probe",
    selection: {
      route: {
        route_id: "custom-openai",
        base_url: "http://127.0.0.1:11434/v1",
      },
    },
  });
  // prettier-ignore
  await expect(page.getByRole("heading", { name: "What can Octos help with?", exact: true, }),).toBeVisible();
});
