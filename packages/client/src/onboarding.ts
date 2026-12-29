import { isRecord } from "./rpc.ts";

export interface LocalProfileCreateParams {
  requested_id?: string;
  name: string;
  username?: string;
  email?: string;
  make_default?: boolean;
}

export interface LocalProfileCreateResult {
  profile_id: string;
  user_id: string;
  name: string;
  created: boolean;
  runtime_mode: string;
}

export interface LlmCatalogEndpoint {
  id: string;
  label?: string;
  base_url?: string;
  api_key_env?: string;
  api_type?: string;
}

export interface LlmCatalogModel {
  id: string;
  endpoints: LlmCatalogEndpoint[];
  /** USD per million uncached input / output tokens from the Core catalog. */
  rates?: { input: number; output: number };
  /** Tokens, from Core's model catalog; absent when it records none. */
  context_window?: number;
  /** Tokens, from Core's model catalog; absent when it records none. */
  max_output?: number;
  /** Official-route model declarations; omission means unknown. */
  supports_vision?: boolean;
  supports_tools?: boolean;
}

export interface LlmCatalogFamily {
  id: string;
  default_base_url?: string;
  env: string;
  models: LlmCatalogModel[];
}

export interface LlmCatalogResult {
  families: LlmCatalogFamily[];
}

export interface LlmRouteSelection {
  route_id: string;
  label?: string;
  base_url?: string;
  api_key_env: string;
  api_type: string;
}

/** rc11's closed, per-model configuration schema; null and omission inherit. */
export interface LlmInferenceOverrides {
  temperature?: number | null;
  top_p?: number | null;
  context_window?: number | null;
  reasoning_effort?: "none" | "low" | "medium" | "high" | "max" | null;
  model_hints?: {
    uses_completion_tokens?: boolean;
    fixed_temperature?: boolean;
    lacks_vision?: boolean;
    lacks_video?: boolean;
    retain_tool_images?: boolean;
    merge_system_messages?: boolean;
    reasoning_style?:
      | "none"
      | "effort"
      | "effort_and_thinking_toggle"
      | "effort_max_only"
      | "effort_low_high_max"
      | "thinking_toggle";
  } | null;
}

export interface LlmSelection extends LlmInferenceOverrides {
  family_id: string;
  model_id: string;
  route: LlmRouteSelection;
}

export interface LlmProvisionParams {
  profile_id?: string;
  selection: LlmSelection;
  /** Omit to reuse the secret already saved for selection.route.api_key_env. */
  api_key?: string;
  set_primary?: boolean;
}

export interface LlmTestResult {
  profile_id: string;
  applied: boolean;
  message: string;
  error?: string;
}

export interface LlmUpsertResult {
  profile_id: string;
  applied: boolean;
}

/** Reads profile configuration, rather than the session-scoped model picker. */
export interface ProfileLlmConfigReadParams {
  profile_id?: string;
}

export interface ProfileLlmConfiguredRoute {
  route_id?: string;
  label?: string;
  base_url?: string;
  api_key_env?: string;
  api_type?: string;
}

/** A secret-free projection of one configured primary or fallback model. */
export interface ProfileLlmConfiguredModel extends LlmInferenceOverrides {
  family_id: string;
  model_id: string;
  route: ProfileLlmConfiguredRoute;
  has_api_key: boolean;
  selected: boolean;
  available: boolean;
  /** The read contains configuration this client's closed write schema cannot preserve. */
  edit_blocked?: true;
}

export interface ProfileLlmConfigResult {
  profile_id: string;
  primary: ProfileLlmConfiguredModel | null;
  fallbacks: ProfileLlmConfiguredModel[];
}

export interface LlmModelFetchSelection {
  family_id: string;
  route: LlmRouteSelection;
}

export interface LlmFetchModelsParams {
  profile_id?: string;
  selection: LlmModelFetchSelection;
  /** Omit to reuse the secret already saved for selection.route.api_key_env. */
  api_key?: string;
}

export interface LlmFetchModelsResult {
  profile_id: string;
  family_id: string;
  models: string[];
  reason?: string;
}

export interface ProfileLlmDeleteParams {
  profile_id?: string;
  family_id: string;
  model_id: string;
  route_id: string;
}

export interface ProfileLlmDeleteResult extends ProfileLlmConfigResult {
  applied: boolean;
}

export interface ProfileLlmListParams {
  session_id: string;
  profile_id?: string;
}

export interface ProfileLlmModel {
  model: string;
  provider: string;
  title: string;
  family?: string;
  route?: string;
  route_label?: string;
  selected: boolean;
  available: boolean;
}

export interface ProfileLlmListResult {
  session_id: string;
  models: ProfileLlmModel[];
  /**
   * Octos 3.0 lists no route for this profile, yet the server may still run
   * on its own model (`OCTOS_MODEL`, or `octos init` for another profile).
   */
  server_default?: true;
}

export interface ProfileLlmSelectParams extends ProfileLlmListParams {
  family_id: string;
  model_id: string;
  route_id?: string;
}

export interface ProfileLlmSelectResult {
  session_id: string;
  selected: ProfileLlmModel;
  applied: boolean;
  restart_required?: boolean;
  runtime_policy_stamp?: unknown;
}

const MAX_MODELS = 500;
const MAX_TEXT = 4_096;

export function parseLocalProfileCreateResult(
  value: unknown,
): LocalProfileCreateResult | null {
  if (!isRecord(value)) return null;
  // v3-slim: { profile: { id, display_name, ... }, user: { id, ... }, created }
  if (
    value.profile_id === undefined &&
    isRecord(value.profile) &&
    isRecord(value.user) &&
    typeof value.created === "boolean"
  ) {
    const profileId = text(value.profile.id);
    const userId = text(value.user.id);
    const name =
      text(value.profile.display_name) ??
      text(value.profile.name) ??
      text(value.user.name) ??
      profileId;
    if (!profileId || !userId || !name) return null;
    return {
      profile_id: profileId,
      user_id: userId,
      name,
      created: value.created,
      runtime_mode: "solo",
    };
  }
  const profileId = text(value.profile_id);
  const userId = text(value.user_id);
  const name = text(value.name);
  const runtimeMode = text(value.runtime_mode);
  if (
    !profileId ||
    !userId ||
    !name ||
    !runtimeMode ||
    typeof value.created !== "boolean"
  ) {
    return null;
  }
  return {
    profile_id: profileId,
    user_id: userId,
    name,
    created: value.created,
    runtime_mode: runtimeMode,
  };
}

const INFERENCE_KEYS = [
  "temperature",
  "top_p",
  "context_window",
  "reasoning_effort",
  "model_hints",
] as const;
const HINT_BOOLEAN_KEYS = [
  "uses_completion_tokens",
  "fixed_temperature",
  "lacks_vision",
  "lacks_video",
  "retain_tool_images",
  "merge_system_messages",
] as const;
const HINT_KEYS: readonly string[] = [...HINT_BOOLEAN_KEYS, "reasoning_style"];
const REASONING_STYLES = [
  "none",
  "effort",
  "effort_and_thinking_toggle",
  "effort_max_only",
  "effort_low_high_max",
  "thinking_toggle",
];

/** Copies only Core-accepted fields; never a provider request-body passthrough. */
export function parseLlmInferenceOverrides(
  value: unknown,
): LlmInferenceOverrides | null {
  if (
    !isRecord(value) ||
    Object.keys(value).some(
      (key) => !(INFERENCE_KEYS as readonly string[]).includes(key),
    )
  )
    return null;
  const result: LlmInferenceOverrides = {};
  for (const key of ["temperature", "top_p", "context_window"] as const) {
    if (!Object.hasOwn(value, key)) continue;
    const item = value[key];
    if (item === null) {
      result[key] = null;
      continue;
    }
    if (typeof item !== "number" || !Number.isFinite(item)) return null;
    if (
      key === "context_window"
        ? !Number.isInteger(item) || item < 1 || item > 0xffffffff
        : item < 0 || item > (key === "temperature" ? 2 : 1)
    )
      return null;
    result[key] = item;
  }
  if (Object.hasOwn(value, "reasoning_effort")) {
    const item = value.reasoning_effort;
    if (
      item !== null &&
      item !== "none" &&
      item !== "low" &&
      item !== "medium" &&
      item !== "high" &&
      item !== "max"
    )
      return null;
    result.reasoning_effort = item;
  }
  if (Object.hasOwn(value, "model_hints")) {
    const hints = value.model_hints;
    if (hints === null) result.model_hints = null;
    else {
      if (
        !isRecord(hints) ||
        Object.keys(hints).some((key) => !HINT_KEYS.includes(key))
      )
        return null;
      const parsed: NonNullable<LlmInferenceOverrides["model_hints"]> = {};
      for (const key of HINT_BOOLEAN_KEYS) {
        if (!Object.hasOwn(hints, key)) continue;
        const item = hints[key];
        if (typeof item !== "boolean") return null;
        parsed[key] = item;
      }
      if (Object.hasOwn(hints, "reasoning_style")) {
        const style = hints.reasoning_style;
        if (typeof style !== "string" || !REASONING_STYLES.includes(style))
          return null;
        parsed.reasoning_style = style as NonNullable<
          LlmInferenceOverrides["model_hints"]
        >["reasoning_style"] &
          string;
      }
      result.model_hints = parsed;
    }
  }
  return result;
}

function text(value: unknown): string | null {
  return typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_TEXT
    ? value
    : null;
}

export type LocalModelService = "ollama" | "lm_studio";
export interface LocalModel {
  id: string;
  vision: boolean | null;
  tools: boolean | null;
}
export interface LocalModelInventory {
  service: LocalModelService;
  status:
    | "available"
    | "unreachable"
    | "authentication_required"
    | "invalid_response";
  models: LocalModel[];
}

/** UPCR-2026-R86FDE405. An empty inventory is different from a failed service. */
export function parseLocalModelInventory(
  value: unknown,
): LocalModelInventory[] | null {
  if (
    !isRecord(value) ||
    !Array.isArray(value.services) ||
    value.services.length !== 2
  )
    return null;
  const services: LocalModelInventory[] = [];
  for (const row of value.services) {
    if (!isRecord(row)) return null;
    const { service, status, models } = row;
    if (
      (service !== "ollama" && service !== "lm_studio") ||
      services.some((previous) => previous.service === service) ||
      (status !== "available" &&
        status !== "unreachable" &&
        status !== "authentication_required" &&
        status !== "invalid_response") ||
      !Array.isArray(models) ||
      models.length > MAX_MODELS ||
      (status !== "available" && models.length)
    )
      return null;
    const inventory: LocalModel[] = [];
    const ids = new Set<string>();
    for (const model of models) {
      if (
        !isRecord(model) ||
        typeof model.id !== "string" ||
        !text(model.id) ||
        ids.has(model.id) ||
        (model.vision !== null && typeof model.vision !== "boolean") ||
        (model.tools !== null && typeof model.tools !== "boolean")
      )
        return null;
      inventory.push({
        id: model.id,
        vision: model.vision,
        tools: model.tools,
      });
      ids.add(model.id);
    }
    services.push({ service, status, models: inventory });
  }
  return services;
}
