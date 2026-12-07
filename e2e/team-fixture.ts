import type { Page } from "@playwright/test";
import { advertiseOperations, interceptRequests, sendResult } from "./wire";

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
          entries: [
            { path: "report.md", kind: "file", size_bytes: paper.length },
          ],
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
