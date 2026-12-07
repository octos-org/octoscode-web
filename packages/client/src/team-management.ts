import {
  supportsFeature,
  supportsMethod,
  type UiProtocolCapabilities,
} from "./protocol.ts";
import { isRecord } from "./rpc.ts";
import { TEAM_FEATURE, seatOf, type TeamSeat } from "./team.ts";

const text = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

// Fixture-only contract. T-1147 will replace these wire names and the
// actor-scoped owner flag together when Core publishes the contract.
const TEAM_OWNER_FIXTURE_FEATURE = "team.owner_management.fixture.v1";
const OWNER_METHODS = {
  roster: "team/owner_fixture/roster",
  invite: "team/owner_fixture/invite",
  revoke: "team/owner_fixture/revoke",
  resend: "team/owner_fixture/resend",
  setSeat: "team/owner_fixture/set_seat",
  remove: "team/owner_fixture/remove",
} as const;

export function canManageTeam(caps: UiProtocolCapabilities | undefined) {
  return (
    supportsFeature(caps, TEAM_FEATURE) &&
    supportsFeature(caps, TEAM_OWNER_FIXTURE_FEATURE) &&
    Object.values(OWNER_METHODS).every((method) => supportsMethod(caps, method))
  );
}

export type TeamRoster = ReturnType<typeof parseRoster>;
type RosterInvitation = TeamRoster["invitations"][number];

export type TeamMutation =
  | { kind: "invite"; email: string; workspace_id: string; seat: TeamSeat }
  | { kind: "revoke" | "resend"; invitation_id: string }
  | {
      kind: "setSeat";
      membership_id: string;
      workspace_id: string;
      seat: TeamSeat;
    }
  | { kind: "remove"; membership_id: string };

function checkedRows<T>(raw: unknown, parse: (row: unknown) => T | null): T[] {
  if (!Array.isArray(raw)) throw new Error("Invalid team roster");
  return raw.map((item) => {
    const row = parse(item);
    if (!row) throw new Error("Invalid team roster");
    return row;
  });
}

function parseRoster(raw: unknown) {
  if (
    !isRecord(raw) ||
    typeof raw.revision !== "number" ||
    !Number.isSafeInteger(raw.revision) ||
    raw.revision < 0
  ) {
    throw new Error("Invalid team roster revision");
  }
  return {
    revision: raw.revision,
    workspaces: checkedRows(raw.workspaces, (v) =>
      isRecord(v) && text(v.id) && text(v.label)
        ? { id: v.id, label: v.label }
        : null,
    ),
    invitations: checkedRows(raw.invitations, (v) => {
      if (!isRecord(v)) return null;
      const seat = seatOf(v.seat);
      const { id, email, workspace_id, state, expires_at } = v;
      return text(id) &&
        text(email) &&
        text(workspace_id) &&
        seat &&
        (state === "pending" || state === "expired" || state === "revoked") &&
        text(expires_at) &&
        Number.isFinite(Date.parse(expires_at))
        ? ({ id, email, workspace_id, seat, state, expires_at } as const)
        : null;
    }),
    members: checkedRows(raw.members, (v) =>
      isRecord(v) && text(v.id) && text(v.email)
        ? {
            id: v.id,
            email: v.email,
            grants: checkedRows(v.grants, (grant) => {
              if (!isRecord(grant)) return null;
              const seat = seatOf(grant.seat);
              return text(grant.workspace_id) && seat
                ? { workspace_id: grant.workspace_id, seat }
                : null;
            }),
          }
        : null,
    ),
  };
}

export type TeamManagementCommands = ReturnType<typeof teamManagementCommands>;

export function teamManagementCommands(client: {
  request(method: string, params: unknown): Promise<unknown>;
}) {
  return {
    async roster() {
      return parseRoster(await client.request(OWNER_METHODS.roster, {}));
    },
    async mutate(
      mutation: TeamMutation,
      revision: number,
    ): Promise<
      | { status: "conflict"; roster: TeamRoster }
      | {
          status: "applied";
          roster: TeamRoster;
          issued: { token: string; invitation: RosterInvitation } | null;
        }
    > {
      const { kind, ...params } = mutation;
      const raw = await client.request(OWNER_METHODS[kind], {
        ...params,
        expected_revision: revision,
      });
      if (
        !isRecord(raw) ||
        (raw.status !== "applied" && raw.status !== "conflict")
      ) {
        throw new Error("Invalid team update receipt");
      }
      const roster = parseRoster(raw.roster);
      if (roster.revision <= revision)
        throw new Error("Stale team update receipt");
      if (raw.status === "conflict") return { status: raw.status, roster };

      const linkIssued = kind === "invite" || kind === "resend";
      if (!linkIssued) return { status: raw.status, roster, issued: null };
      const invitation = roster.invitations.find(
        (row) => row.id === raw.invitation_id && row.state === "pending",
      );
      if (!invitation || !text(raw.invitation_token)) {
        throw new Error("Missing one-time invitation receipt");
      }
      return {
        status: raw.status,
        roster,
        issued: { token: raw.invitation_token, invitation },
      };
    },
  };
}
