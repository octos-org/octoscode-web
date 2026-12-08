import { supportsFeature, supportsMethod } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

/** Cross-session inbox (UPCR-2026-R4F86D414, octos#4078). */
export const SESSION_PENDING_FEATURE = "session.pending.v1";
export const SESSION_PENDING_LIST = "session/pending/list";
export const SESSION_PENDING_UPDATED = "session/pending/updated";

export interface PendingPrompt {
  readonly id: string;
  readonly turnId: string;
  readonly title: string;
}

export interface PendingSession {
  readonly sessionId: string;
  readonly profileId: string;
  readonly workspaceRoot: string | null;
  readonly latestMs: number;
  readonly approvals: readonly PendingPrompt[];
  readonly questions: readonly PendingPrompt[];
  readonly failed: {
    readonly turnId: string;
    readonly code: string;
    readonly message: string;
  } | null;
  readonly files: readonly { readonly turnId: string; readonly path: string }[];
}

export function supportsPendingInbox(
  capabilities: UiProtocolCapabilities | undefined,
): boolean {
  return (
    supportsFeature(capabilities, SESSION_PENDING_FEATURE) &&
    supportsMethod(capabilities, SESSION_PENDING_LIST)
  );
}

const text = (value: unknown): string | null =>
  typeof value === "string" ? value : null;

function prompts(value: unknown, idKey: string): PendingPrompt[] | null {
  if (!Array.isArray(value)) return null;
  const rows: PendingPrompt[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const id = text(item[idKey]);
    if (!id) return null;
    rows.push({
      id,
      turnId: text(item.turn_id) ?? "",
      title: text(item.title) ?? text(item.tool_name) ?? "",
    });
  }
  return rows;
}

function parseSession(value: unknown): PendingSession | null {
  if (!isRecord(value)) return null;
  const sessionId = text(value.session_id);
  const profileId = text(value.profile_id);
  const approvals = prompts(value.approvals ?? [], "approval_id");
  const questions = prompts(value.questions ?? [], "question_id");
  if (!sessionId || profileId === null || !approvals || !questions) return null;
  const failed = isRecord(value.failed)
    ? {
        turnId: text(value.failed.turn_id) ?? "",
        code: text(value.failed.code) ?? "",
        message: text(value.failed.message) ?? "",
      }
    : null;
  const files = Array.isArray(value.files)
    ? value.files.flatMap((file) => {
        const path = isRecord(file) ? text(file.path) : null;
        return path && isRecord(file)
          ? [{ turnId: text(file.turn_id) ?? "", path }]
          : [];
      })
    : [];
  return {
    sessionId,
    profileId,
    workspaceRoot: text(value.workspace_root),
    latestMs: typeof value.latest_ms === "number" ? value.latest_ms : 0,
    approvals,
    questions,
    failed,
    files,
  };
}

export function parsePendingList(value: unknown): PendingSession[] | null {
  if (!isRecord(value) || !Array.isArray(value.sessions)) return null;
  const sessions: PendingSession[] = [];
  for (const row of value.sessions) {
    const session = parseSession(row);
    if (!session) return null;
    sessions.push(session);
  }
  return sessions;
}

export async function listPendingSessions(client: {
  request(method: string, params: unknown): Promise<unknown>;
}): Promise<PendingSession[]> {
  const sessions = parsePendingList(
    await client.request(SESSION_PENDING_LIST, { limit: 200 }),
  );
  if (!sessions)
    throw new Error(`${SESSION_PENDING_LIST} returned an invalid result`);
  return sessions;
}
