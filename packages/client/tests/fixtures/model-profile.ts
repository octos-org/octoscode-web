/** Public route and configured-model fields returned by the model management fixture. */
export const officialRoute = {
  route_id: "official",
  label: "Official",
  base_url: "https://api.z.ai/api/paas/v4",
  api_key_env: "ZAI_API_KEY",
  api_type: "openai",
};

export function publicModel(
  family_id: string,
  model_id: string,
  selected: boolean,
) {
  return {
    family_id,
    model_id,
    selected,
    available: true,
    has_api_key: true,
    route: officialRoute,
  };
}

export function wireModel(model: ReturnType<typeof publicModel>) {
  const { family_id: provider, model_id, route } = model;
  return {
    ...model,
    provider,
    model: model_id,
    route_id: route.route_id,
    base_url: route.base_url,
    api_key_env: route.api_key_env,
  };
}
