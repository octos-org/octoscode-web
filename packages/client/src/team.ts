// Team workspaces (N175 slice 1): invitations and seats. Every surface is
// gated on the advertised feature; an old or solo server never shows team UI.
import type { UiProtocolCapabilities } from "./protocol.ts";
import { supportsFeature, supportsMethod } from "./protocol.ts";
import { isRecord } from "./rpc.ts";

export const TEAM_FEATURE = "team.workspaces.v1";
export const TEAM = {
  invitationPreview: "team/invitation/preview",
  invitationAccept: "team/invitation/accept",
  workspaceList: "team/workspace/list",
  filesList: "team/workspace/files/list",
  previewSign: "team/workspace/preview/sign",
} as const;

export type TeamSeat = "editor" | "reviewer";
type WorkspaceSeat = TeamSeat | "owner";

export interface SharedWorkspace {
  id: string;
  label: string;
  seat: WorkspaceSeat;
  root: string;
}

export interface SharedFile {
  path: string;
  kind: "file" | "dir";
  sizeBytes?: number;
}
export type InvitationState =
  "open" | "accepted" | "expired" | "revoked" | "wrong_account";

export interface InvitationPreview {
  state: InvitationState;
  workspace_label?: string | undefined;
  seat?: TeamSeat | undefined;
  expires_at?: string | undefined;
}

export interface InvitationAcceptance {
  membership_id: string;
  workspace_id: string;
  workspace_label: string;
  seat: TeamSeat;
}

const STATES: readonly InvitationState[] = [
  "open",
  "accepted",
  "expired",
  "revoked",
  "wrong_account",
];
const text = (v: unknown): v is string => typeof v === "string" && v.length > 0;
export const seatOf = (v: unknown): TeamSeat | undefined =>
  v === "editor" || v === "reviewer" ? v : undefined;

export function parseInvitationPreview(v: unknown): InvitationPreview | null {
  if (!isRecord(v)) return null;
  const state = STATES.find((s) => s === v.state);
  if (!state) return null;
  const preview: InvitationPreview = { state };
  if (text(v.workspace_label)) preview.workspace_label = v.workspace_label;
  const seat = seatOf(v.seat);
  if (seat) preview.seat = seat;
  if (text(v.expires_at)) preview.expires_at = v.expires_at;
  return preview;
}

export function parseInvitationAcceptance(
  v: unknown,
): InvitationAcceptance | null {
  if (
    !isRecord(v) ||
    !text(v.membership_id) ||
    !text(v.workspace_id) ||
    !text(v.workspace_label) ||
    !seatOf(v.seat)
  )
    return null;
  return {
    membership_id: v.membership_id,
    workspace_id: v.workspace_id,
    workspace_label: v.workspace_label,
    seat: seatOf(v.seat)!,
  };
}

export function canUseTeam(caps: UiProtocolCapabilities | undefined) {
  return (
    supportsFeature(caps, TEAM_FEATURE) &&
    supportsMethod(caps, TEAM.invitationPreview) &&
    supportsMethod(caps, TEAM.invitationAccept)
  );
}

export function canReadSharedWorkspaces(
  caps: UiProtocolCapabilities | undefined,
) {
  return (
    supportsFeature(caps, TEAM_FEATURE) &&
    [TEAM.workspaceList, TEAM.filesList, TEAM.previewSign].every((method) =>
      supportsMethod(caps, method),
    )
  );
}

function workspaceSeat(value: unknown): WorkspaceSeat | undefined {
  return value === "owner" ? value : seatOf(value);
}

function relativePath(path: unknown): path is string {
  return (
    text(path) &&
    !/^[A-Za-z]:/.test(path) &&
    !path.includes("\\") &&
    !path.includes("\0") &&
    !path
      .split("/")
      .some((segment) => !segment || segment === "." || segment === "..")
  );
}

/** The seat the opened session was granted, when the server reports one. */
export function seatOfOpened(opened: unknown): TeamSeat | undefined {
  return isRecord(opened) ? seatOf(opened.seat) : undefined;
}

export type TeamCommands = ReturnType<typeof teamCommands>;

export function teamCommands(client: {
  request(method: string, params: unknown): Promise<unknown>;
}) {
  return {
    async listWorkspaces(): Promise<SharedWorkspace[]> {
      const result = await client.request(TEAM.workspaceList, {});
      if (!isRecord(result) || !Array.isArray(result.workspaces))
        throw new Error("Invalid shared workspace list");
      return result.workspaces.map((row) => {
        const seat = isRecord(row) ? workspaceSeat(row.seat) : undefined;
        if (
          !isRecord(row) ||
          !text(row.workspace_id) ||
          !text(row.label) ||
          !text(row.root) ||
          !seat
        ) {
          throw new Error("Invalid shared workspace");
        }
        return { id: row.workspace_id, label: row.label, seat, root: row.root };
      });
    },
    async listFiles(
      workspace: SharedWorkspace,
      path: string,
    ): Promise<SharedFile[]> {
      if (path && !relativePath(path))
        throw new Error("Invalid shared folder path");
      const result = await client.request(TEAM.filesList, {
        workspace_id: workspace.id,
        ...(path ? { path } : {}),
      });
      if (
        !isRecord(result) ||
        result.workspace_id !== workspace.id ||
        result.seat !== workspace.seat ||
        !Array.isArray(result.entries)
      ) {
        throw new Error("Invalid shared file list");
      }
      return result.entries.map((entry) => {
        if (
          !isRecord(entry) ||
          !relativePath(entry.path) ||
          (entry.kind !== "file" && entry.kind !== "dir") ||
          entry.path.split("/").slice(0, -1).join("/") !== path
        )
          throw new Error("Invalid shared file");
        return {
          path: entry.path,
          kind: entry.kind,
          ...(typeof entry.size_bytes === "number" &&
          Number.isSafeInteger(entry.size_bytes) &&
          entry.size_bytes >= 0
            ? { sizeBytes: entry.size_bytes }
            : {}),
        };
      });
    },
    async signFile(workspaceId: string, path: string) {
      const result = await client.request(TEAM.previewSign, {
        workspace_id: workspaceId,
        path,
      });
      if (
        !isRecord(result) ||
        !text(result.preview_url) ||
        !text(result.download_url)
      )
        throw new Error("Invalid shared file link");
      return { preview: result.preview_url, download: result.download_url };
    },
    async previewInvitation(token: string) {
      return parseInvitationPreview(
        await client.request(TEAM.invitationPreview, { token }),
      );
    },
    async acceptInvitation(token: string) {
      return parseInvitationAcceptance(
        await client.request(TEAM.invitationAccept, { token }),
      );
    },
  };
}
