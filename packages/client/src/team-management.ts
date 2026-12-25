import {
  supportsFeature,
  supportsMethod,
  type UiProtocolCapabilities,
} from "./protocol.ts";
import { OctosUiProtocolError } from "./protocol-error.ts";
import { isRecord } from "./rpc.ts";
import { TEAM_FEATURE, seatOf, teamCommands, type TeamSeat } from "./team.ts";

const text = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;
const revision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

// Final Core contract (T-1147 + T-1174). Conditional writes are gated on
// their own feature so an older Core with only the invitation flow does not
// show the management surface at all.
export const TEAM_CONDITIONAL_WRITES = "team.conditional-writes.v1";
const OWNER_METHODS = {
  roster: "team/roster/get",
  workspaces: "team/workspace/list",
  create: "team/workspace/create",
  invite: "team/invitation/create",
  revoke: "team/invitation/revoke",
  resend: "team/invitation/resend",
  setSeat: "team/member/seat/set",
  remove: "team/member/remove",
} as const;
const LOGIN_LINK_METHOD = "team/member/login_link";

/** The owner can hand a member a one-time login link (no email needed). */
export function canIssueMemberLoginLink(
  caps: UiProtocolCapabilities | undefined,
) {
  return supportsMethod(caps, LOGIN_LINK_METHOD);
}
const OWNER_SET_METHOD = "team/owner/set";
const CONFLICT_KIND = "team_revision_conflict";

export function canManageTeam(caps: UiProtocolCapabilities | undefined) {
  return (
    supportsFeature(caps, TEAM_FEATURE) &&
    supportsFeature(caps, TEAM_CONDITIONAL_WRITES) &&
    Object.values(OWNER_METHODS).every((method) => supportsMethod(caps, method))
  );
}

/** A deployment admin names the team's first owner. */
export function canSetTeamOwner(caps: UiProtocolCapabilities | undefined) {
  return (
    supportsFeature(caps, TEAM_FEATURE) &&
    supportsMethod(caps, OWNER_SET_METHOD)
  );
}

const failureKind = (error: unknown) =>
  error instanceof OctosUiProtocolError && isRecord(error.data)
    ? error.data.kind
    : undefined;
const isConflict = (error: unknown) =>
  failureKind(error) === CONFLICT_KIND ||
  (error instanceof OctosUiProtocolError && error.code === -32004);
/** Core refused because this account is not the team owner. */
export const notTeamOwner = (error: unknown) =>
  failureKind(error) === "team_owner_required" ||
  (error instanceof OctosUiProtocolError && error.code === -32003);

export type TeamRoster = ReturnType<typeof parseRoster> & {
  workspaces: { id: string; label: string }[];
};

function checkedRows<T>(raw: unknown, parse: (row: unknown) => T | null): T[] {
  if (!Array.isArray(raw)) throw new Error("Invalid team roster");
  return raw.map((item) => {
    const row = parse(item);
    if (!row) throw new Error("Invalid team roster");
    return row;
  });
}

function parseRoster(raw: unknown) {
  if (!isRecord(raw)) throw new Error("Invalid team roster");
  const tenantId = text(raw.tenant_id) ? raw.tenant_id : "default";
  const rawInvitations = Array.isArray(raw.pending_invitations)
    ? raw.pending_invitations
    : Array.isArray(raw.invitations)
      ? raw.invitations
      : null;
  if (!rawInvitations) throw new Error("Invalid team roster");
  const filteredInvitations = rawInvitations.filter(
    (v) => !(isRecord(v) && (v.state ?? v.status) === "accepted"),
  );
  return {
    tenantId,
    invitations: checkedRows(filteredInvitations, (v) => {
      if (!isRecord(v)) return null;
      const seat = seatOf(v.seat);
      const { invitation_id, email, workspace_id, workspace_label } = v;
      const state = v.state ?? v.status;
      return text(invitation_id) &&
        text(email) &&
        text(workspace_id) &&
        text(workspace_label) &&
        seat &&
        (state === "pending" || state === "expired" || state === "revoked") &&
        text(v.expires_at) &&
        Number.isFinite(Date.parse(v.expires_at))
        ? ({
            invitation_id,
            email,
            workspace_id,
            workspace_label,
            seat,
            state,
            expires_at: v.expires_at,
          } as const)
        : null;
    }),
    members: checkedRows(raw.members, (v) =>
      isRecord(v) &&
      text(v.membership_id) &&
      text(v.email) &&
      revision(v.revision)
        ? {
            membership_id: v.membership_id,
            ...(text(v.user_id) ? { user_id: v.user_id } : {}),
            email: v.email,
            is_owner: v.is_owner === true,
            revision: v.revision,
            grants: checkedRows(v.grants, (grant) => {
              if (!isRecord(grant)) return null;
              const seat = seatOf(grant.seat);
              return text(grant.workspace_id) &&
                text(grant.workspace_label) &&
                seat &&
                revision(grant.revision)
                ? {
                    workspace_id: grant.workspace_id,
                    workspace_label: grant.workspace_label,
                    seat,
                    revision: grant.revision,
                  }
                : null;
            }),
          }
        : null,
    ),
  };
}

/// Whether to offer team management, without probing the owner-only roster
/// RPC on every connection: an owner seat in the account's workspace list, or
/// no team workspace at all. A new owner has none yet; anyone else learns from
/// the roster's refusal once they open it. Errors read as false.
export async function probeTeamManagement(client: {
  teamCommands(): ReturnType<typeof teamCommands>;
}): Promise<boolean> {
  try {
    const workspaces = await client.teamCommands().listWorkspaces();
    return !workspaces.length || workspaces.some((w) => w.seat === "owner");
  } catch {
    return false;
  }
}

export type TeamMutation =
  | { kind: "invite"; email: string; workspace_id: string; seat: TeamSeat }
  | { kind: "revoke" | "resend"; invitation_id: string }
  | {
      kind: "setSeat";
      membership_id: string;
      user_id?: string | undefined;
      workspace_id: string;
      seat: TeamSeat;
      member_revision: number;
      grant_revision: number;
    }
  | {
      kind: "remove";
      membership_id: string;
      user_id?: string | undefined;
      member_revision: number;
    };

export type TeamManagementCommands = ReturnType<typeof teamManagementCommands>;

function parseIssuedInvitation(raw: unknown) {
  if (!isRecord(raw) || !text(raw.token))
    throw new Error("Invalid one-time invitation receipt");
  const inv = isRecord(raw.invitation) ? raw.invitation : raw;
  if (
    !text(inv.invitation_id) ||
    !text(inv.email) ||
    !text(inv.workspace_id) ||
    !text(inv.workspace_label) ||
    !text(inv.expires_at) ||
    !Number.isFinite(Date.parse(inv.expires_at))
  ) {
    throw new Error("Invalid one-time invitation receipt");
  }
  const seat = seatOf(inv.seat);
  if (!seat) throw new Error("Invalid one-time invitation receipt");
  return {
    token: raw.token,
    invitation: {
      invitation_id: inv.invitation_id,
      email: inv.email,
      workspace_id: inv.workspace_id,
      workspace_label: inv.workspace_label,
      seat,
      expires_at: inv.expires_at,
    },
  };
}

export function teamManagementCommands(client: {
  request(method: string, params: unknown): Promise<unknown>;
}) {
  return {
    /** A one-time login link token for a member; open it as `?login=<token>`. */
    async memberLoginLink(
      membershipId: string,
      userId?: string,
    ): Promise<string> {
      const raw = await client.request(LOGIN_LINK_METHOD, {
        membership_id: membershipId,
        user_id: userId ?? membershipId,
      });
      if (!isRecord(raw) || !text(raw.token))
        throw new Error("Invalid login link");
      return raw.token;
    },
    async setOwner(userId: string): Promise<void> {
      await client.request(OWNER_SET_METHOD, { user_id: userId });
    },
    /** A new team workspace; the owner holds it until they invite others. */
    async createWorkspace(label: string) {
      const raw = await client.request(OWNER_METHODS.create, { label });
      const wsId =
        isRecord(raw) && text(raw.workspace_id)
          ? raw.workspace_id
          : isRecord(raw) &&
              isRecord(raw.workspace) &&
              text(raw.workspace.workspace_id)
            ? raw.workspace.workspace_id
            : null;
      if (!wsId) throw new Error("Invalid team workspace");
      return { workspaceId: wsId, roster: await this.roster() };
    },
    async roster() {
      const [rosterRaw, workspaces] = await Promise.all([
        client.request(OWNER_METHODS.roster, {}),
        teamCommands(client).listWorkspaces(),
      ]);
      return { ...parseRoster(rosterRaw), workspaces };
    },
    async mutate(mutation: TeamMutation): Promise<
      | { status: "conflict"; roster: TeamRoster }
      | {
          status: "applied";
          roster: TeamRoster;
          issued: ReturnType<typeof parseIssuedInvitation> | null;
        }
    > {
      const { kind } = mutation;
      try {
        switch (kind) {
          case "invite":
          case "resend": {
            const params =
              kind === "invite"
                ? {
                    email: mutation.email,
                    workspace_id: mutation.workspace_id,
                    seat: mutation.seat,
                  }
                : { invitation_id: mutation.invitation_id };
            const raw = await client.request(OWNER_METHODS[kind], params);
            const issued = parseIssuedInvitation(raw);
            return { status: "applied", roster: await this.roster(), issued };
          }
          case "revoke":
            await client.request(OWNER_METHODS.revoke, {
              invitation_id: mutation.invitation_id,
            });
            return {
              status: "applied",
              roster: await this.roster(),
              issued: null,
            };
          case "setSeat":
            await client.request(OWNER_METHODS.setSeat, {
              membership_id: mutation.membership_id,
              ...(mutation.user_id ? { user_id: mutation.user_id } : {}),
              workspace_id: mutation.workspace_id,
              seat: mutation.seat,
              member_revision: mutation.member_revision,
              grant_revision: mutation.grant_revision,
              expected_revision: mutation.grant_revision,
            });
            return {
              status: "applied",
              roster: await this.roster(),
              issued: null,
            };
          case "remove":
            await client.request(OWNER_METHODS.remove, {
              membership_id: mutation.membership_id,
              ...(mutation.user_id ? { user_id: mutation.user_id } : {}),
              member_revision: mutation.member_revision,
              expected_revision: mutation.member_revision,
            });
            return {
              status: "applied",
              roster: await this.roster(),
              issued: null,
            };
        }
      } catch (error) {
        if (isConflict(error)) {
          return { status: "conflict", roster: await this.roster() };
        }
        throw error;
      }
    },
  };
}
