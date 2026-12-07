// Team workspaces (N175 slice 1): invitations and seats. Every surface is
// gated on the advertised feature; an old or solo server never shows team UI.
import type { UiProtocolCapabilities } from "./protocol.ts";
import { supportsFeature, supportsMethod } from "./protocol.ts";
import { isRecord } from "./rpc.ts";

export const TEAM_FEATURE = "team.workspaces.v1";
export const TEAM = {
  invitationPreview: "team/invitation/preview",
  invitationAccept: "team/invitation/accept",
} as const;

export type TeamSeat = "editor" | "reviewer";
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

/** The seat the opened session was granted, when the server reports one. */
export function seatOfOpened(opened: unknown): TeamSeat | undefined {
  return isRecord(opened) ? seatOf(opened.seat) : undefined;
}

export type TeamCommands = ReturnType<typeof teamCommands>;

export function teamCommands(client: {
  request(method: string, params: unknown): Promise<unknown>;
}) {
  return {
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
