import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  FIXTURE_PROTOCOL_SOCKET,
  messageBox,
  startSession,
} from "./fixture-session";
import {
  advertiseOperations,
  interceptRequests,
  sendError,
  sendResult,
} from "./wire";
import gateway from "./fixtures/site-presets-gateway.json" with { type: "json" };
import { axeViolations } from "./axe";

/**
 * T-0420/T-0555: a skill source is reviewed against what the server reports.
 * A Core without `profile.skills.reviewed_install.v1` keeps the review
 * read-only and the page must never send an install; a Core WITH it installs
 * exactly the reviewed commit+digest and nothing else. The registry is
 * answered here with the shapes Core returns, and every install frame is
 * counted.
 */
const SEARCH = "profile/skills/registry/search";
const INSTALL = "profile/skills/install";
const INSTALL_REVIEWED = "profile/skills/install_reviewed";
const LIST = "profile/skills/list";
const REVIEWED_FEATURE = "profile.skills.reviewed_install.v1";
const REVIEWED_COMMIT = "a".repeat(40);
const PACKAGED_DESCRIPTION = "Instructions shipped with reviewed-one";
const REVIEWED_DIGEST = "b".repeat(64);
const REVIEWED_AT = "2026-11-11T00:00:00Z";

const SAMPLE = {
  name: "sample",
  description: "Makes samples",
  repo: "example/sample",
  version: "1.0.0",
  author: "Example Author",
  license: "MIT",
  skills: ["sample-one", "sample-two"],
  requires: ["git", "node"],
  provides_tools: true,
  tags: ["demo"],
  installed: false,
  installed_skills: [] as string[],
};
// What the one real registry row looks like: every optional fact missing.
const BARE = {
  ...SAMPLE,
  name: "bare",
  description: "Says little",
  repo: "example/bare",
  version: null,
  author: null,
  license: null,
  skills: [] as string[],
  requires: [] as string[],
  provides_tools: false,
  tags: [] as string[],
};

interface Fake {
  /** Every install request the page sends, answered or not. */
  installs: Record<string, unknown>[];
  /** Typed refusal the next reviewed install answers with, or "hang". */
  installFails: string | null;
  /** Skills the server lists after the install, for the re-read. */
  listed: Record<string, unknown>[];
}

/** The reviewed sample pins its commit and this host's signed artifact. */
const REVIEWED = {
  ...SAMPLE,
  name: "reviewed",
  repo: "example/reviewed",
  skills: ["news"],
  source_commit: REVIEWED_COMMIT,
  reviewed_at: REVIEWED_AT,
  binaries: {
    "linux-x86_64": {
      url: "https://hub.example/reviewed-linux.tar.gz",
      sha256: REVIEWED_DIGEST,
      signature: "sig-1",
    },
  },
};

async function fakeRegistry(page: Page, options: { reviewed?: boolean } = {}) {
  const methods = options.reviewed
    ? [SEARCH, INSTALL, INSTALL_REVIEWED, LIST]
    : [SEARCH, INSTALL, LIST];
  const fake: Fake = {
    installs: [],
    installFails: null,
    listed: [],
  };
  await interceptRequests(
    page,
    ({ id, method, params }, route) => {
      const reply = (result: unknown) => sendResult(route, id, result);
      const profile_id = params?.profile_id;
      if (method === LIST) {
        reply({
          profile_id,
          count: fake.listed.length,
          skills: fake.listed,
        });
      } else if (method === SEARCH) {
        reply({
          profile_id,
          packages: [options.reviewed ? REVIEWED : SAMPLE, BARE],
          ...(options.reviewed ? { server_platform: "linux-x86_64" } : {}),
        });
      } else if (method === INSTALL_REVIEWED) {
        fake.installs.push(params);
        if (fake.installFails === "hang") {
          // Never reply: the client's request timeout makes the outcome
          // genuinely unknown while the socket stays healthy.
        } else if (fake.installFails) {
          sendError(route, id, {
            code: -32602,
            message: `registry entry changed`,
            data: { kind: fake.installFails },
          });
        } else {
          fake.listed = [
            {
              name: "news",
              version: "1.0.0",
              description: PACKAGED_DESCRIPTION,
              tool_count: 0,
              source_repo: "example/reviewed",
              source_commit: REVIEWED_COMMIT,
              reviewed_at: REVIEWED_AT,
              artifact_sha256: REVIEWED_DIGEST,
            },
          ];
          reply({
            profile_id,
            ok: true,
            installed: ["reviewed"],
            package: "reviewed",
            repo: "example/reviewed",
            source_commit: REVIEWED_COMMIT,
            reviewed_at: REVIEWED_AT,
            platform: "linux-x86_64",
            artifact_sha256: REVIEWED_DIGEST,
            artifact_bytes: 42,
          });
        }
      } else if (method === INSTALL) {
        fake.installs.push({ legacy: true, ...params });
        sendError(route, id, {
          code: -32601,
          message: "Unexpected legacy install",
        });
      } else return false;
      return true;
    },
    (frame) =>
      advertiseOperations(
        frame.result,
        methods,
        options.reviewed ? [REVIEWED_FEATURE] : [],
      ),
    FIXTURE_PROTOCOL_SOCKET,
  );
  return fake;
}

async function start(page: Page) {
  await startSession(page, `/workspace/skill-review-${Date.now()}`);
  const composer = messageBox(page);
  await composer.fill("/skills");
  await composer.press("Enter");
  return page.getByRole("dialog", { name: "Profile skills" });
}

async function openWorkflows(page: Page) {
  await page.getByRole("button", { name: "Skills", exact: true }).click();
  await page.getByRole("menuitem", { name: "Skill workflows" }).click();
  return page.getByRole("dialog", { name: "Skill workflows" });
}

async function searchRegistry(dialog: Locator) {
  await dialog.getByRole("button", { name: "Search registry" }).click();
  await expect(dialog.getByText("Makes samples")).toBeVisible();
}

const review = (dialog: Locator) =>
  dialog.getByRole("region", { name: "Source review" });
const fact = (panel: Locator, label: string) =>
  panel
    .locator("dl > div")
    .filter({ has: panel.page().getByText(label, { exact: true }) })
    .locator("dd");
/** Nothing in the dialog may offer to install, in either language. */
async function expectNoInstallControl(dialog: Locator) {
  await expect(
    dialog.getByRole("button", { name: /install|安装/i }),
  ).toHaveCount(0);
}

test("reviews what the server reports, read only", async ({ page }) => {
  const fake = await fakeRegistry(page);
  const dialog = await start(page);
  await searchRegistry(dialog);

  await dialog
    .getByRole("button", { name: "Review the source of sample" })
    .click();
  const panel = review(dialog);
  for (const [label, value] of Object.entries({
    Source: "example/sample",
    Branch: "main (server default)",
    Package: "sample",
    Version: "1.0.0",
    Author: "Example Author",
    License: "MIT",
    "Skills included": "sample-one, sample-two",
    "Required tools": "git, node",
    "Executable tools": "The registry says it provides them",
    "Signature or checksum": "Not reported by the server",
  }))
    await expect(fact(panel, label)).toHaveText(value);
  await expect(panel.getByRole("link", { name: "#2321" })).toBeVisible();
  await expect(panel).toContainText("Nobody has inspected the source for you");
  await expect(panel).not.toContainText(/safe|verified|trusted/i);
  await expectNoInstallControl(dialog);

  expect(
    await axeViolations(page, '[role="dialog"]', [
      "wcag2a",
      "wcag2aa",
      "wcag22aa",
    ]),
  ).toEqual([]);

  // Pointing the same source at another branch drops the stale review; the
  // new review is still read-only, even from the keyboard.
  const repo = dialog.getByLabel("Repository or server-side path");
  const branch = dialog.getByLabel("Branch (server default: main)");
  await expect(repo).toHaveValue("example/sample");
  await branch.fill("moved");
  await expect(panel).toHaveCount(0);
  await branch.press("Enter");
  await repo.press("Enter");
  await dialog.getByRole("button", { name: "Review source" }).click();
  await expect(fact(panel, "Branch")).toHaveText("moved");
  await expectNoInstallControl(dialog);
  await page.keyboard.press("Enter");
  await panel.getByRole("button", { name: "Close review" }).click();
  await expect(panel).toHaveCount(0);
  expect(fake.installs).toHaveLength(0);
});

test("reviews an unlisted source without storing it", async ({ page }) => {
  await fakeRegistry(page, { reviewed: true });
  const dialog = await start(page);
  await dialog
    .getByLabel("Repository or server-side path")
    .fill("https://me:s3cret-source-token@example.com/a.git");
  await dialog.getByRole("button", { name: "Review source" }).click();
  await expect(fact(review(dialog), "Source")).toHaveText(
    "https://[redacted]@example.com/a.git",
  );
  await expectNoInstallControl(dialog);
  await expect(dialog.getByRole("link", { name: "#2321" })).toHaveCount(0);
  const stored = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
  expect(stored).not.toContain("s3cret-source-token");
  expect(stored).not.toContain("example.com/a.git");
});

async function reviewRegistryPackage(dialog: Locator) {
  await searchRegistry(dialog);
  await dialog
    .getByRole("button", { name: "Review the source of reviewed" })
    .click();
}

async function requestReviewedInstall(dialog: Locator) {
  await review(dialog)
    .getByRole("button", { name: "Install this reviewed object" })
    .click();
  return dialog.getByRole("region", { name: "Confirm skill change" });
}

test("installs exactly the reviewed object and re-reads the server", async ({
  page,
}) => {
  const fake = await fakeRegistry(page, { reviewed: true });
  await startSession(page, "/workspace/skill-workflow-review");
  await messageBox(page).fill("Today's headlines");
  await openWorkflows(page);
  await page
    .getByRole("button", { name: "Review the source of reviewed" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Profile skills" });
  const panel = review(dialog);
  await expect(fact(panel, "Reviewed commit")).toHaveText(REVIEWED_COMMIT);
  await expect(fact(panel, "Signature or checksum")).toHaveText(
    REVIEWED_DIGEST,
  );
  await expect(panel).toContainText("install exactly this reviewed commit");

  const confirm = await requestReviewedInstall(dialog);
  await expect(confirm).toContainText(REVIEWED_COMMIT);
  await expect(confirm).toContainText(REVIEWED_DIGEST);
  await expect(
    confirm.getByRole("heading", { name: "Confirm reviewed install" }),
  ).toBeFocused();
  const confirmBtn = confirm.getByRole("button", { name: "Confirm install" });
  const inDialog = await confirmBtn.evaluate((el) => {
    const btn = el.getBoundingClientRect();
    const dlg = el.closest('[role="dialog"]')!.getBoundingClientRect();
    return btn.top >= dlg.top && btn.bottom <= dlg.bottom;
  });
  expect(inDialog).toBe(true);
  expect(fake.installs).toHaveLength(0);
  await confirmBtn.click();

  await expect(dialog.getByText(PACKAGED_DESCRIPTION)).toBeVisible();
  expect(fake.installs).toEqual([
    {
      profile_id: "_main",
      package: "reviewed",
      repo: "example/reviewed",
      source_commit: REVIEWED_COMMIT,
      reviewed_at: REVIEWED_AT,
      platform: "linux-x86_64",
      artifact: { sha256: REVIEWED_DIGEST, signature: "sig-1" },
      force: false,
    },
  ]);
  await expect(dialog.getByRole("status").last()).toContainText(
    REVIEWED_COMMIT.slice(0, 12),
  );
  // The installed row shows what the server reports after the re-read.
  await expect(dialog.getByText(REVIEWED_COMMIT).first()).toBeVisible();
  await expect(panel).toHaveCount(0);

  // A refused install names its package, keeps the server's words folded
  // away, and replaces the earlier success instead of standing under it.
  await reviewRegistryPackage(dialog);
  await requestReviewedInstall(dialog);
  fake.installFails = "reviewed_install_registry_mismatch";
  await confirm.getByRole("button", { name: "Confirm install" }).click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText(
    "reviewed wasn't installed: the registry changed since this review",
  );
  await expect(alert.getByText("registry entry changed")).toBeHidden();
  await expect(dialog.getByText(/at the reviewed commit/)).toHaveCount(0);
  await expect(panel).toHaveCount(0);
  expect(fake.installs).toHaveLength(2);
  expect(fake.installs[1]).not.toHaveProperty("legacy");
  await dialog.getByRole("button", { name: "Close skills" }).click();
  await expect(
    page.getByRole("dialog", { name: "Skill workflows" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(messageBox(page)).toHaveValue("Today's headlines");
});

test("an unconfirmed install is re-read from the server, never claimed", async ({
  page,
}) => {
  // The client waits 30s before calling an unanswered request unknown.
  test.setTimeout(120_000);
  const fake = await fakeRegistry(page, { reviewed: true });
  const dialog = await start(page);
  await reviewRegistryPackage(dialog);
  const confirm = await requestReviewedInstall(dialog);
  // The socket drops before any receipt: the outcome is genuinely unknown.
  fake.installFails = "hang";
  await confirm.getByRole("button", { name: "Confirm install" }).click();

  // The alert lands only after the client's 30s request timeout.
  await expect(dialog.getByRole("alert")).toContainText(
    "did not confirm this install",
    { timeout: 45_000 },
  );
  await expect(dialog.getByRole("alert")).not.toContainText(/installed/i);
  await expect.poll(() => fake.installs.length).toBe(1);
});

test("site presets follow the installed skill version and the gateway page order", async ({
  page,
}) => {
  const fake = await fakeRegistry(page);
  const site = {
    name: "mofa-site",
    version: "0.1.0",
    source_repo: "mofa-org/mofa-skills",
    tool_count: 1,
  };
  fake.listed = [site];
  await startSession(page, "/workspace/site-presets");
  const dialog = await openWorkflows(page);
  await dialog.getByRole("combobox").selectOption("Build a website");
  const chooser = dialog.getByRole("combobox", { name: "Website preset" });
  for (const { id, template, pages } of gateway.presets) {
    await chooser.selectOption(id);
    await expect(dialog.getByText(`Template: ${template}`)).toBeVisible();
    await expect(dialog.getByRole("listitem").locator("code")).toHaveText(
      pages,
    );
  }
  site.version = "0.1.1";
  await dialog.getByRole("button", { name: "Refresh skills" }).click();
  await expect(dialog.getByRole("status")).toContainText("unavailable");
  await expect(chooser).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "Add to draft" }),
  ).toHaveCount(0);
});
