import type { NextRoute } from "../../src/next-llm.ts";

export function savedRoute(
  provider: string,
  model: string,
  base_url: string,
  label: string,
  changes: Partial<NextRoute> = {},
): NextRoute {
  return {
    id: label.toLowerCase(),
    provider,
    base_url,
    label,
    has_api_key: false,
    models: [model],
    is_default: true,
    ...changes,
  };
}

export function selection(
  family_id: string,
  model_id: string,
  route_id: string,
  label = "",
  base_url = "",
  api_type = "",
) {
  return {
    family_id,
    model_id,
    route: { route_id, label, base_url, api_type, api_key_env: "" },
  };
}

/** Two saved keyless routes share the same gateway and model. */
export function oaspRoutes() {
  const provider = "oasp";
  const base_url = "ws://127.0.0.1:8000/v1/oasp/ws";
  const model = "DeepSeek-V4.1-Flash";
  const profile = {
    default_model: model,
    routes: ["West", "East"].map((label) =>
      savedRoute(provider, model, base_url, label, {
        is_default: label === "East",
      }),
    ),
  };
  const family = {
    provider,
    display_name: "OASP",
    default_base_url: base_url,
    default_models: [],
    supports_effort: true,
  };
  return { profile, family, base_url, provider };
}

export function modelUpdate() {
  const base_url = "https://api.z.ai/api/paas/v4";
  const saved = savedRoute("zai", "glm-5.2", base_url, "Z", {
    id: "llm_1",
    has_api_key: true,
  });
  const update = {
    profile_id: "coding",
    api_key: "key",
    selection: selection("zai", "glm-5.3", saved.id, saved.label, base_url),
  };
  const profile = { routes: [saved], default_model: "glm-5.2" };
  const responses = [profile, { route: saved }, { profile: {} }];

  return { saved, update, responses };
}
