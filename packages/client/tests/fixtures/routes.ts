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
