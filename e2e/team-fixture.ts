import { expect, type Page, type WebSocketRoute } from "@playwright/test";
import {
  advertiseOperations,
  interceptRequests,
  sendError,
  sendResult,
} from "./wire";
import {
  authenticate,
  messageBox,
  startSession,
  submitWithEnter,
} from "./fixture-session";

const METHODS = ["team/invitation/preview", "team/invitation/accept"];
const SHARED = [
  "team/workspace/list",
  "team/workspace/files/list",
  "team/workspace/preview/sign",
];
const FEATURE = "team.workspaces.v1";
const workspace = {
  workspace_id: "w1",
  label: "Reports",
  root: "/workspace/reports",
  seat: "reviewer",
  revision: 1,
};
export const paper = "Visibility is granted by the current seat.";
type TeamOptions = {
  preview?: object;
  seat?: string;
  advertise?: boolean;
  reports?: boolean | "missing";
};

export async function teamRoute(page: Page, opts: TeamOptions = {}) {
  const methods = opts.reports ? [...METHODS, ...SHARED] : METHODS;
  let accepted = false;
  const requestedFiles: string[] = [];
  await interceptRequests(
    page,
    (frame, socket) => {
      const seat = opts.seat ?? "editor";
      const replies: Record<string, () => unknown> = {
        [METHODS[0]!]: () =>
          opts.preview ?? {
            state: "open",
            workspace_label: "Reports",
            seat,
            expires_at: "2099-01-01T00:00:00Z",
          },
        [METHODS[1]!]: () => {
          accepted = true;
          return {
            membership_id: "m1",
            workspace_id: "w1",
            workspace_label: "Reports",
            seat,
          };
        },
        [SHARED[0]!]: () => ({
          workspaces:
            opts.reports === true && accepted ? [{ ...workspace, seat }] : [],
        }),
        [SHARED[1]!]: () => ({
          workspace_id: "w1",
          seat,
          entries: [{ path: "report.md", kind: "file", size: paper.length }],
        }),
        [SHARED[2]!]: () => ({
          preview_url: "/api/team/preview/paper",
          download_url: "/api/team/download/paper",
        }),
      };
      if (!frame.method || !methods.includes(frame.method)) return;
      if (frame.method === SHARED[1] || frame.method === SHARED[2]) {
        requestedFiles.push(frame.method);
      }
      sendResult(socket, frame.id, replies[frame.method]!());
      return true;
    },
    (frame) => {
      if (opts.advertise !== false)
        advertiseOperations(frame.result, methods, [FEATURE]);
      if (opts.seat && frame.result?.opened)
        frame.result.opened.seat = opts.seat;
    },
  );
  if (opts.reports)
    await page.route(/\/api\/team\/(preview|download)\/paper/, (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/markdown",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: paper,
      }),
    );
  return requestedFiles;
}

export interface TeamWsEntry {
  workspace_id: string;
  label: string;
  root: string;
  seat: "editor" | "reviewer";
  revision: number;
}

export async function teamRevocationFixture(
  page: Page,
  initialWorkspaces: TeamWsEntry[],
  initialListMode: "ready" | "hold" | "error" = "ready",
) {
  let workspaces = initialWorkspaces.map((w) => ({ ...w }));
  let listMode = initialListMode;
  let activeSocket: WebSocketRoute | null = null;
  let heldLists: Array<{ socket: WebSocketRoute; id: string | number }> = [];
  let heldTurn: { session_id: string; turn_id: string } | null = null;
  const methods = [...METHODS, ...SHARED];

  await interceptRequests(
    page,
    (frame, socket) => {
      activeSocket = socket;
      if (frame.method === "turn/start") {
        const text = frame.params?.input?.[0]?.text;
        if (text === "Hold turn on A") {
          const session_id = String(frame.params.session_id);
          const turn_id = String(frame.params.turn_id);
          heldTurn = { session_id, turn_id };
          sendResult(socket, frame.id, { accepted: true, session_id, turn_id });
          socket.send(
            JSON.stringify({
              jsonrpc: "2.0",
              method: "turn/started",
              params: { session_id, turn_id },
            }),
          );
          return true;
        }
      }
      if (frame.method !== SHARED[0]) return;
      if (listMode === "hold") {
        heldLists.push({ socket, id: frame.id });
        return true;
      }
      if (listMode === "error") {
        sendError(socket, frame.id, { code: -32603, message: "list failed" });
        return true;
      }
      sendResult(socket, frame.id, {
        workspaces: workspaces.map((w) => ({ ...w })),
      });
      return true;
    },
    (frame) => {
      advertiseOperations(frame.result, methods, [FEATURE]);
      const opened = frame.result?.opened;
      if (opened?.workspace_root) {
        const matched = workspaces.find(
          (w) => w.root === opened.workspace_root,
        );
        if (matched) opened.seat = matched.seat;
      }
    },
  );

  return {
    setWorkspaces(next: TeamWsEntry[]) {
      workspaces = next.map((w) => ({ ...w }));
    },
    setListMode(mode: "ready" | "hold" | "error") {
      listMode = mode;
    },
    releaseHeldLists() {
      const batch = heldLists;
      heldLists = [];
      for (const item of batch) {
        sendResult(item.socket, item.id, {
          workspaces: workspaces.map((w) => ({ ...w })),
        });
      }
    },
    pushApprovalOnHeldTurn() {
      if (!activeSocket || !heldTurn) throw new Error("no held turn");
      activeSocket.send(
        JSON.stringify({
          jsonrpc: "2.0",
          method: "approval/requested",
          params: {
            session_id: heldTurn.session_id,
            turn_id: heldTurn.turn_id,
            approval_id: `approval-${heldTurn.turn_id}`,
            tool_name: "shell",
            title: "Run product checks?",
            body: "The agent wants to run the repository checks.",
            approval_kind: "command",
            risk: "medium",
            typed_details: { command: { command_line: "pnpm check" } },
          },
        }),
      );
    },
    pushRevoked(params: {
      workspace_id?: string;
      new_seat?: "reviewer" | null;
      reason: string;
    }) {
      if (!activeSocket) throw new Error("no active team socket");
      activeSocket.send(
        JSON.stringify({
          jsonrpc: "2.0",
          method: "team/grant/revoked",
          params,
        }),
      );
    },
  };
}

export async function openWorkspacePath(page: Page, cwd: string) {
  await page.goto("/");
  await authenticate(page);
  const manual = page.getByRole("button", { name: "Enter path manually" });
  const pathInput = page.getByLabel("Server workspace path");
  await expect(manual.or(pathInput).first()).toBeVisible();
  if (await manual.isVisible()) await manual.click();
  await pathInput.fill(cwd);
  await pathInput.press("Enter");
}

export async function openEditorAWithBetaRecent(page: Page) {
  await startSession(page, "/workspace/beta");
  const addBtn = page.getByRole("button", { name: "Add workspace" });
  await addBtn.click();
  const manual = page.getByRole("button", { name: "Enter path manually" });
  const pathInput = page.getByLabel("Server workspace path");
  await expect(manual.or(pathInput).first()).toBeVisible();
  if (await manual.isVisible()) await manual.click();
  await pathInput.fill("/workspace/alpha");
  await pathInput.press("Enter");
  await expect(page.locator(".team-seat-chip")).toHaveText("Editor seat");
  const conversation = page.getByRole("region", { name: "Conversation" });
  const box = messageBox(page);
  await submitWithEnter(box, "Hold turn on A");
  await expect(conversation.getByText("Hold turn on A")).toBeVisible();
  await submitWithEnter(box, "Queued follow-up on A");
  await expect(page.getByText("1 queued")).toBeVisible();
  await box.fill("Unsent draft on A");
}

export async function expectEditorAIntact(page: Page) {
  const conversation = page.getByRole("region", { name: "Conversation" });
  await expect(page.locator(".team-seat-chip")).toHaveText("Editor seat");
  await expect(page.getByTestId("team-revoked-state")).toHaveCount(0);
  await expect(page.getByTestId("team-revocation-banner")).toHaveCount(0);
  await expect(conversation.getByText("Hold turn on A")).toBeVisible();
  await expect(page.getByText("1 queued")).toBeVisible();
  await expect(messageBox(page)).toHaveValue("Unsent draft on A");
  await expect(messageBox(page)).toBeEnabled();
  await expect(page.getByRole("button", { name: "Scheduled" })).toBeVisible();
}

export async function verifyScopedTeamRevocation(page: Page) {
  const wsA: TeamWsEntry = {
    workspace_id: "wA",
    label: "Alpha",
    root: "/workspace/alpha",
    seat: "editor",
    revision: 1,
  };
  const wsB: TeamWsEntry = {
    workspace_id: "wB",
    label: "Beta",
    root: "/workspace/beta",
    seat: "editor",
    revision: 1,
  };
  // 1. Cold-start list loading: targeted B remove never clears A's timeline/draft/queue,
  // temporarily holds protected actions, then unlocks A and removes B from recents once ready.
  const fix = await teamRevocationFixture(page, [wsA, wsB], "hold");
  await openEditorAWithBetaRecent(page);
  fix.pushRevoked({
    workspace_id: "wB",
    new_seat: null,
    reason: "grant_revoked",
  });
  await expect(page.getByText("Checking workspace access…")).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Conversation" })
      .getByText("Hold turn on A"),
  ).toBeVisible();
  await expect(page.getByText("1 queued")).toBeVisible();
  fix.setWorkspaces([wsA, wsB]);
  fix.setListMode("ready");
  fix.releaseHeldLists();
  await expectEditorAIntact(page);
  await expect(page.getByRole("treeitem", { name: "beta" })).toHaveCount(0);

  // 2. Last-known directory preserved across list error: targeted B downgrade & remove
  // leave A's editor controls (write, run, approval, scheduled, queue, draft) completely intact.
  fix.setListMode("error");
  fix.pushRevoked({
    workspace_id: "wB",
    new_seat: "reviewer",
    reason: "downgraded",
  });
  await expectEditorAIntact(page);
  fix.pushRevoked({
    workspace_id: "wB",
    new_seat: null,
    reason: "grant_revoked",
  });
  await expectEditorAIntact(page);

  // Also verify pending approval on A survives B downgrade while list is in error,
  // then disappears immediately on consecutive B + A downgrade while list is loading!
  fix.pushApprovalOnHeldTurn();
  await expect(page.getByRole("button", { name: "Allow once" })).toBeVisible();
  fix.pushRevoked({
    workspace_id: "wB",
    new_seat: "reviewer",
    reason: "downgraded",
  });
  await expect(page.getByRole("button", { name: "Allow once" })).toBeVisible();
  await expect(page.locator(".team-seat-chip")).toHaveText("Editor seat");

  // 3. Consecutive rapid B + A events while list is loading: B does not cross-bleed,
  // and targeted A downgrade takes effect immediately via last-known directory.
  fix.setListMode("hold");
  fix.pushRevoked({
    workspace_id: "wB",
    new_seat: null,
    reason: "grant_revoked",
  });
  fix.pushRevoked({
    workspace_id: "wA",
    new_seat: "reviewer",
    reason: "downgraded",
  });
  await expect(page.locator(".team-seat-chip")).toHaveText("Reviewer seat");
  await expect(page.getByTestId("team-revocation-banner")).toContainText(
    "read-only reviewer",
  );
  await expect(page.getByText("1 queued")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Allow once" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Scheduled" })).toHaveCount(0);
}
