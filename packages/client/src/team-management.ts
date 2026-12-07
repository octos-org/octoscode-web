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
  invite: "team/invitation/create",
  revoke: "team/invitation/revoke",
  resend: "team/invitation/resend",
  setSeat: "team/member/seat/set",
  remove: "team/member/remove",
} as const;
const CONFLICT_KIND = "team_revision_conflict";

export function canManageTeam(caps: UiProtocolCapabilities | undefined) {
  return (
    supportsFeature(caps, TEAM_FEATURE) &&
    supportsFeature(caps, TEAM_CONDITIONAL_WRITES) &&
    Object.values(OWNER_METHODS).every((method) => supportsMethod(caps, method))
  );
}

function isConflict(error: unknown): boolean {
  return (
    error instanceof OctosUiProtocolError &&
    isRecord(error.data) &&
    error.data.kind === CONFLICT_KIND
  );
}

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

/// Owner check without probing the owner-only roster RPC: an owner seat in
/// the account's workspace list. Errors and third accounts read as false.
export async function probeTeamOwner(client: {
  teamCommands(): ReturnType<typeof teamCommands>;
}): Promise<boolean> {
  try {
    return (await client.teamCommands().listWorkspaces()).some(
      (w) => w.seat === "owner",
    );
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

export function teamManagementCommands(client: {
  request(method: string, params: unknown): Promise<unknown>;
}) {
  return {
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
