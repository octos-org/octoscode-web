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
export const TEAM_OWNERSHIP_TRANSFER_FEATURE = "team.ownership-transfer.v1";
export const TEAM_AUDIT_FEATURE = "team.audit.v1";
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
const TRANSFER_METHODS = {
  create: "team/owner/transfer/create",
  get: "team/owner/transfer/get",
  accept: "team/owner/transfer/accept",
  cancel: "team/owner/transfer/cancel",
} as const;
const AUDIT_METHOD = "team/audit/list";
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

export function canTransferOwnership(caps: UiProtocolCapabilities | undefined) {
  return (
    supportsFeature(caps, TEAM_FEATURE) &&
    supportsFeature(caps, TEAM_OWNERSHIP_TRANSFER_FEATURE) &&
    Object.values(TRANSFER_METHODS).every((method) =>
      supportsMethod(caps, method),
    )
  );
}

export function canReadTeamAudit(caps: UiProtocolCapabilities | undefined) {
  return (
    supportsFeature(caps, TEAM_FEATURE) &&
    supportsFeature(caps, TEAM_AUDIT_FEATURE) &&
    supportsMethod(caps, AUDIT_METHOD)
  );
}

const failureKind = (error: unknown) =>
  error instanceof OctosUiProtocolError && isRecord(error.data)
    ? error.data.kind
    : undefined;
const isConflict = (error: unknown) => failureKind(error) === CONFLICT_KIND;
/** Core refused because this account is not the team owner. */
export const notTeamOwner = (error: unknown) =>
  failureKind(error) === "team_owner_required";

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
  if (!isRecord(raw) || !text(raw.tenant_id))
    throw new Error("Invalid team roster");
  return {
    tenantId: raw.tenant_id,
    invitations: checkedRows(raw.pending_invitations, (v) => {
      if (!isRecord(v)) return null;
      const seat = seatOf(v.seat);
      const { invitation_id, email, workspace_id, workspace_label, state } = v;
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
      workspace_id: string;
      seat: TeamSeat;
      member_revision: number;
      grant_revision: number;
    }
  | { kind: "remove"; membership_id: string; member_revision: number };

export type TeamManagementCommands = ReturnType<typeof teamManagementCommands>;

function parseIssuedInvitation(raw: unknown) {
  if (
    !isRecord(raw) ||
    !text(raw.invitation_id) ||
    !text(raw.token) ||
    !text(raw.email) ||
    !text(raw.workspace_id) ||
    !text(raw.workspace_label) ||
    !text(raw.expires_at) ||
    !Number.isFinite(Date.parse(raw.expires_at))
  ) {
    throw new Error("Invalid one-time invitation receipt");
  }
  const seat = seatOf(raw.seat);
  if (!seat) throw new Error("Invalid one-time invitation receipt");
  return {
    token: raw.token,
    invitation: {
      invitation_id: raw.invitation_id,
      email: raw.email,
      workspace_id: raw.workspace_id,
      workspace_label: raw.workspace_label,
      seat,
      expires_at: raw.expires_at,
    },
  };
}

export interface TeamOwnershipTransfer {
  transfer_id: string;
  from_member_id: string;
  from_user_id: string;
  from_email: string;
  to_member_id: string;
  to_user_id: string;
  to_email: string;
  state: string;
  expires_at: string;
  created_at: string;
  role: "sender" | "recipient";
}

export interface TeamAuditEntry {
  id: string;
  timestamp: string;
  actor_user_id: string;
  actor_member_id?: string;
  workspace_id?: string;
  action: string;
  target_id?: string;
  outcome: "allowed" | "denied";
  reason_kind?: string;
  correlation_id: string;
}

export interface TeamAuditQuery {
  actor?: string;
  action?: string;
  workspace_id?: string;
  outcome?: "allowed" | "denied" | "";
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export interface TeamAuditPage {
  entries: TeamAuditEntry[];
  total: number;
  limit: number;
  offset: number;
  retention_days: number;
}

function parseTransfer(raw: unknown): TeamOwnershipTransfer {
  if (
    !isRecord(raw) ||
    !text(raw.transfer_id) ||
    !text(raw.from_member_id) ||
    !text(raw.from_user_id) ||
    !text(raw.from_email) ||
    !text(raw.to_member_id) ||
    !text(raw.to_user_id) ||
    !text(raw.to_email) ||
    !text(raw.state) ||
    !text(raw.expires_at) ||
    !text(raw.created_at) ||
    (raw.role !== "sender" && raw.role !== "recipient")
  ) {
    throw new Error("Invalid ownership transfer");
  }
  return {
    transfer_id: raw.transfer_id,
    from_member_id: raw.from_member_id,
    from_user_id: raw.from_user_id,
    from_email: raw.from_email,
    to_member_id: raw.to_member_id,
    to_user_id: raw.to_user_id,
    to_email: raw.to_email,
    state: raw.state,
    expires_at: raw.expires_at,
    created_at: raw.created_at,
    role: raw.role,
  };
}

function parseAuditPage(raw: unknown): TeamAuditPage {
  if (
    !isRecord(raw) ||
    !Array.isArray(raw.entries) ||
    !revision(raw.total) ||
    !revision(raw.limit) ||
    !revision(raw.offset) ||
    !revision(raw.retention_days)
  ) {
    throw new Error("Invalid team audit page");
  }
  const entries = checkedRows(raw.entries, (v): TeamAuditEntry | null => {
    if (
      !isRecord(v) ||
      !text(v.id) ||
      !text(v.timestamp) ||
      !text(v.actor_user_id) ||
      !text(v.action) ||
      (v.outcome !== "allowed" && v.outcome !== "denied") ||
      !text(v.correlation_id)
    ) {
      return null;
    }
    return {
      id: v.id,
      timestamp: v.timestamp,
      actor_user_id: v.actor_user_id,
      action: v.action,
      outcome: v.outcome,
      correlation_id: v.correlation_id,
      ...(text(v.actor_member_id)
        ? { actor_member_id: v.actor_member_id }
        : {}),
      ...(text(v.workspace_id) ? { workspace_id: v.workspace_id } : {}),
      ...(text(v.target_id) ? { target_id: v.target_id } : {}),
      ...(text(v.reason_kind) ? { reason_kind: v.reason_kind } : {}),
    };
  });
  return {
    entries,
    total: raw.total,
    limit: raw.limit,
    offset: raw.offset,
    retention_days: raw.retention_days,
  };
}

export function teamManagementCommands(client: {
  request(method: string, params: unknown): Promise<unknown>;
}) {
  return {
    /** A one-time login link token for a member; open it as `?login=<token>`. */
    async memberLoginLink(membershipId: string): Promise<string> {
      const raw = await client.request(LOGIN_LINK_METHOD, {
        membership_id: membershipId,
      });
      if (!isRecord(raw) || !text(raw.token))
        throw new Error("Invalid login link");
      return raw.token;
    },
    async setOwner(userId: string): Promise<void> {
      await client.request(OWNER_SET_METHOD, { user_id: userId });
    },
    async pendingTransfer(): Promise<TeamOwnershipTransfer | null> {
      const raw = await client.request(TRANSFER_METHODS.get, {});
      if (!isRecord(raw) || raw.transfer == null) return null;
      return parseTransfer(raw.transfer);
    },
    async createOwnershipTransfer(
      targetMembershipId: string,
      ownerMemberRevision?: number,
    ): Promise<TeamOwnershipTransfer> {
      const raw = await client.request(TRANSFER_METHODS.create, {
        target_membership_id: targetMembershipId,
        ...(ownerMemberRevision !== undefined
          ? { owner_member_revision: ownerMemberRevision }
          : {}),
      });
      return parseTransfer(raw);
    },
    async acceptOwnershipTransfer(transferId: string): Promise<void> {
      await client.request(TRANSFER_METHODS.accept, {
        transfer_id: transferId,
      });
    },
    async cancelOwnershipTransfer(transferId: string): Promise<void> {
      await client.request(TRANSFER_METHODS.cancel, {
        transfer_id: transferId,
      });
    },
    async listAudit(query: TeamAuditQuery = {}): Promise<TeamAuditPage> {
      const params: Record<string, unknown> = {};
      if (query.actor?.trim()) params.actor = query.actor.trim();
      if (query.action?.trim()) params.action = query.action.trim();
      if (query.workspace_id?.trim())
        params.workspace_id = query.workspace_id.trim();
      if (query.outcome === "allowed" || query.outcome === "denied")
        params.outcome = query.outcome;
      if (query.from?.trim()) params.from = query.from.trim();
      if (query.to?.trim()) params.to = query.to.trim();
      if (query.limit !== undefined) params.limit = query.limit;
      if (query.offset !== undefined) params.offset = query.offset;
      const raw = await client.request(AUDIT_METHOD, params);
      return parseAuditPage(raw);
    },
    /** A new team workspace; the owner holds it until they invite others. */
    async createWorkspace(label: string) {
      const raw = await client.request(OWNER_METHODS.create, { label });
      if (!isRecord(raw) || !text(raw.workspace_id))
        throw new Error("Invalid team workspace");
      return { workspaceId: raw.workspace_id, roster: await this.roster() };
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
              workspace_id: mutation.workspace_id,
              seat: mutation.seat,
              member_revision: mutation.member_revision,
              grant_revision: mutation.grant_revision,
            });
            return {
              status: "applied",
              roster: await this.roster(),
              issued: null,
            };
          case "remove":
            await client.request(OWNER_METHODS.remove, {
              membership_id: mutation.membership_id,
              member_revision: mutation.member_revision,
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
