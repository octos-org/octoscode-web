import {
  supportsFeature,
  supportsMethod,
  type UiProtocolCapabilities,
} from "./protocol.ts";
import { OctosUiProtocolError } from "./protocol-error.ts";
import { isRecord } from "./rpc.ts";
import { TEAM_FEATURE } from "./team.ts";

export const TEAM_SPEND_FEATURE = "team.spend.v1";

const SPEND_METHODS = {
  limitsGet: "team/spend/limits/get",
  limitsSet: "team/spend/limits/set",
  usageGet: "team/spend/usage/get",
  overridesList: "team/spend/overrides/list",
  overrideRespond: "team/spend/override/respond",
} as const;

export function canUseTeamSpend(caps: UiProtocolCapabilities | undefined) {
  return (
    supportsFeature(caps, TEAM_FEATURE) &&
    supportsFeature(caps, TEAM_SPEND_FEATURE) &&
    Object.values(SPEND_METHODS).every((method) => supportsMethod(caps, method))
  );
}

export type TeamSpendTarget =
  | { kind: "team" }
  | { kind: "member"; membership_id: string }
  | { kind: "job"; job_id: string };

export interface TeamSpendBalance {
  scope: string;
  utc_date?: string | undefined;
  charged_microusd: number;
  reserved_microusd: number;
  unknown_count: number;
}

export interface TeamSpendPolicy {
  target: TeamSpendTarget;
  revision: number;
  daily_microusd: number | null;
  per_session_microusd: number | null;
  lifetime_microusd: number | null;
  updated_at?: string | undefined;
  member_user_id?: string | undefined;
  member_email?: string | undefined;
  daily_balance?: TeamSpendBalance | undefined;
}

export interface TeamSpendLimitsView {
  utc_date: string;
  is_owner: boolean;
  team?: TeamSpendPolicy | undefined;
  members: TeamSpendPolicy[];
  jobs?: TeamSpendPolicy[] | undefined;
}

export interface TeamBlockedLimit {
  scope: string;
  limit_microusd: number;
  charged_microusd: number;
  reserved_microusd: number;
  remaining_microusd: number;
  extra_microusd?: number | undefined;
}

export interface TeamSpendOverride {
  override_id: string;
  attempt_id: string;
  charged_member_id: string;
  charged_user_id: string;
  charged_email?: string | undefined;
  workspace_id: string;
  session_id: string;
  job_id?: string | undefined;
  origin_kind: string;
  reason_kind: "limit_exceeded" | "unknown_price" | string;
  model: string;
  route: string;
  estimated_max_microusd: number | null;
  affected_limits: TeamBlockedLimit[];
  policy_revision: number;
  status: string;
  approved_max_microusd: number | null;
  decided_by_member_id?: string | undefined;
  created_at: string;
  decided_at?: string | undefined;
}

export interface TeamUsageTotals {
  known_microusd: number;
  unknown_runs: number;
  total_runs: number;
  input_tokens: number;
  output_tokens: number;
}

export interface TeamMemberUsage {
  membership_id: string;
  user_id?: string | undefined;
  email?: string | undefined;
  totals: TeamUsageTotals;
}

export interface TeamUsageSummary {
  is_owner: boolean;
  team_total?: TeamUsageTotals | undefined;
  members: TeamMemberUsage[];
  unattributed?: TeamUsageTotals | undefined;
}

export interface TeamSpendCommands {
  getLimits: (target?: TeamSpendTarget) => Promise<TeamSpendLimitsView>;
  setLimits: (params: {
    target: TeamSpendTarget;
    expected_revision: number;
    daily_microusd?: number | null;
    per_session_microusd?: number | null;
    lifetime_microusd?: number | null;
  }) => Promise<TeamSpendPolicy>;
  getUsage: (params?: {
    workspace_id?: string;
    from_date?: string;
    to_date?: string;
  }) => Promise<TeamUsageSummary>;
  listOverrides: (status?: string) => Promise<TeamSpendOverride[]>;
  respondOverride: (params: {
    override_id: string;
    decision: "approve" | "deny";
    approved_max_microusd?: number;
  }) => Promise<TeamSpendOverride>;
}

export function teamSpendErrorKind(error: unknown): string | undefined {
  return error instanceof OctosUiProtocolError &&
    isRecord(error.data) &&
    typeof error.data.kind === "string"
    ? error.data.kind
    : undefined;
}

export function createTeamSpendCommands(
  request: (
    method: string,
    params: Record<string, unknown>,
  ) => Promise<unknown>,
): TeamSpendCommands {
  return {
    getLimits: async (target) =>
      (await request(
        SPEND_METHODS.limitsGet,
        target ? { target } : {},
      )) as TeamSpendLimitsView,
    setLimits: async (params) =>
      (await request(SPEND_METHODS.limitsSet, {
        target: params.target,
        expected_revision: params.expected_revision,
        ...(params.daily_microusd !== undefined
          ? { daily_microusd: params.daily_microusd }
          : {}),
        ...(params.per_session_microusd !== undefined
          ? { per_session_microusd: params.per_session_microusd }
          : {}),
        ...(params.lifetime_microusd !== undefined
          ? { lifetime_microusd: params.lifetime_microusd }
          : {}),
      })) as TeamSpendPolicy,
    getUsage: async (params = {}) =>
      (await request(SPEND_METHODS.usageGet, {
        ...(params.workspace_id ? { workspace_id: params.workspace_id } : {}),
        ...(params.from_date ? { from_date: params.from_date } : {}),
        ...(params.to_date ? { to_date: params.to_date } : {}),
      })) as TeamUsageSummary,
    listOverrides: async (status) => {
      const res = await request(
        SPEND_METHODS.overridesList,
        status ? { status } : {},
      );
      if (!isRecord(res) || !Array.isArray(res.overrides)) {
        throw new Error("Invalid team spend overrides response");
      }
      return res.overrides as TeamSpendOverride[];
    },
    respondOverride: async (params) =>
      (await request(SPEND_METHODS.overrideRespond, {
        override_id: params.override_id,
        decision: params.decision,
        ...(params.approved_max_microusd !== undefined
          ? { approved_max_microusd: params.approved_max_microusd }
          : {}),
      })) as TeamSpendOverride,
  };
}
