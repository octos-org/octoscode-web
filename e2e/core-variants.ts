import type { Page } from "@playwright/test";
import {
  advertiseOperations,
  interceptRequests,
  sendResult,
  sendError,
} from "./wire";

/** Core variant with a text field instead of a multiple-choice question. */
export async function connectorQuestion(page: Page) {
  const respond = "mcp/elicitation/respond";
  const replies: unknown[] = [];
  const scope = {
    profile_id: "_main",
    session_id: "",
    turn_id: "",
    request_id: "paper-1",
  };
  const receipt = { request_id: scope.request_id, status: "submitted" };
  const feature = "mcp.elicitation.form_text.v1";
  await interceptRequests(
    page,
    (request, socket) => {
      if (request.method !== respond) return;
      replies.push(request.params);
      sendResult(socket, request.id, receipt);
      return true;
    },
    (frame) => {
      advertiseOperations(frame.result, [respond], [feature]);
      if (frame.method !== "user_question/requested") return;
      scope.session_id = frame.params.session_id;
      scope.turn_id = frame.params.turn_id;
      frame.method = "mcp/elicitation/requested";
      frame.params = {
        ...scope,
        connector_id: "paper_board",
        connector_name: "Paper Board",
        message: "Choose a label",
        field: {
          name: "label",
          type: "string",
          required: true,
        },
      };
    },
  );

  return { scope, replies };
}

/** Replay deliveries from the retained copy after their workspace sources disappear. */
export async function archivedDeliveries(page: Page) {
  const deliveredReads: string[] = [];
  const withoutSizes = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(withoutSizes);
    if (value === null || typeof value !== "object") return;
    const record = value as { type?: unknown; data?: { size_bytes?: number } };
    if (record.type === "file_attached" && record.data)
      record.data.size_bytes = 0;
    Object.values(record).forEach(withoutSizes);
  };
  await interceptRequests(
    page,
    (frame, socket) => {
      if (frame.method !== "session/files/read") return;
      if (!frame.params.path.startsWith(".artifacts/delivered/")) {
        sendError(socket, frame.id, {
          code: -32004,
          message: "workspace file was not found",
          data: { kind: "workspace_file_not_found" },
        });
        return true;
      }
      deliveredReads.push(frame.params.path);
    },
    withoutSizes,
  );

  return deliveredReads;
}

// prettier-ignore
type PreviewLine = { kind: string; content: string; old_line?: number; new_line?: number };

// prettier-ignore
export const replacement: PreviewLine[] = [
  { kind: "context", content: "// Preserve every character of the proposed edit", old_line: 1, new_line: 1 },
  { kind: "removed", content: '\tconst 名称 = "旧值😀"; return false;  ', old_line: 2 },
  { kind: "added", content: '\tconst 名称 = "新值🌏"; return true;  ', new_line: 2 },
  { kind: "context", content: 'const html = "<img src=x onerror=alert(1)>";', old_line: 3, new_line: 3 },
];

export function diffPreview(page: Page) {
  return interceptRequests(page, undefined, (response, request) => {
    if (request?.method !== "diff/preview/get") return;
    response.result.preview.title = "Review precise code changes";
    response.result.preview.files = [
      {
        path: "src/settings.ts",
        status: "modified",
        hunks: [{ header: "@@ -1,3 +1,3 @@", lines: replacement }],
      },
    ];
  });
}

/** Each upload receives its own profile-bound handle, even for equal filenames. */
export async function observeUploads(page: Page) {
  const names: string[] = [];
  await page.route("**/api/upload", async (route) => {
    const request = route.request();
    const name = /filename="([^"]+)"/.exec(request.postData()!)![1]!;
    names.push(name);
    const profile = request.headers()["x-profile-id"];
    const id = Buffer.from(`${profile}/${names.length}`).toString("base64url");
    await route.fulfill({ json: [`up/${id}/${name}`] });
  });

  return names;
}
