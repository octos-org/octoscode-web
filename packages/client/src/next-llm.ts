/**
 * Octos 3.0 (`next`) keeps a profile's models as provider routes, each with a
 * stored key and a list of model names, plus one default model. The model
 * settings and the composer's model picker still speak the 2.x shapes
 * (`primary`/`fallbacks`, family + route per model), so this module turns one
 * into the other at the client edge and leaves the UI as it is.
 */
import { isRecord } from "./rpc.ts";
import type {
  LlmCatalogResult,
  LlmFetchModelsParams,
  LlmFetchModelsResult,
  LlmProvisionParams,
  LlmTestResult,
  ProfileLlmConfigResult,
  ProfileLlmConfiguredModel,
  ProfileLlmListResult,
  ProfileLlmModel,
} from "./onboarding.ts";

export interface NextRoute {
  id: string;
  provider: string;
  label: string;
  base_url: string;
  has_api_key: boolean;
  models: string[];
  is_default: boolean;
}

export interface NextProfileModels {
  routes: NextRoute[];
  defaultModel: string | null;
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

export function readNextProfileModels(
  value: unknown,
): NextProfileModels | null {
  if (!isRecord(value) || !Array.isArray(value.routes)) return null;
  const routes: NextRoute[] = [];
  for (const route of value.routes) {
    if (!isRecord(route) || !text(route.id) || !text(route.provider))
      return null;
    routes.push({
      id: text(route.id),
      provider: text(route.provider),
      label: text(route.label) || text(route.provider),
      base_url: text(route.base_url),
      has_api_key: route.has_api_key === true,
      models: Array.isArray(route.models)
        ? route.models.filter((model): model is string => !!text(model))
        : [],
      is_default: route.is_default === true,
    });
  }
  return {
    routes,
    defaultModel: text(value.default_model) || null,
  };
}

/** Default route first, so its default model becomes the primary. */
function ordered(models: NextProfileModels) {
  const routes = [...models.routes].sort(
    (left, right) => Number(right.is_default) - Number(left.is_default),
  );
  const primary = routes[0];
  const defaultModel = models.defaultModel ?? primary?.models[0];
  return routes.flatMap((route) =>
    route.models.map((model) => ({
      route,
      model,
      selected: route === primary && model === defaultModel,
    })),
  );
}

export function configFromNext(
  value: unknown,
  profileId: string,
): ProfileLlmConfigResult | null {
  const models = readNextProfileModels(value);
  if (!models) return null;
  const entries: ProfileLlmConfiguredModel[] = ordered(models).map(
    ({ route, model, selected }) => ({
      family_id: route.provider,
      model_id: model,
      route: {
        route_id: route.id,
        label: route.label,
        base_url: route.base_url,
        api_type: route.provider,
      },
      has_api_key: route.has_api_key,
      selected,
      available: true,
    }),
  );
  const primary = entries.find((entry) => entry.selected) ?? entries[0] ?? null;
  return {
    profile_id: profileId,
    primary,
    fallbacks: entries.filter((entry) => entry !== primary),
  };
}

export function sessionModelsFromNext(
  value: unknown,
  sessionId: string,
): ProfileLlmListResult | null {
  const models = readNextProfileModels(value);
  if (!models) return null;
  return {
    session_id: sessionId,
    ...(models.routes.length ? {} : { server_default: true as const }),
    models: ordered(models).map(
      ({ route, model, selected }): ProfileLlmModel => ({
        model,
        provider: route.provider,
        title: model,
        family: route.provider,
        route: route.id,
        route_label: route.label,
        selected,
        available: true,
      }),
    ),
  };
}

export function catalogFromNext(value: unknown): LlmCatalogResult | null {
  if (!isRecord(value) || !Array.isArray(value.providers)) return null;
  return {
    families: value.providers.filter(isRecord).map((provider) => {
      const id = text(provider.provider);
      const endpoint = {
        id,
        label: text(provider.display_name) || id,
        base_url: text(provider.default_base_url),
        api_type: id,
      };
      const keyless = id === "openai_compatible" || id === "oasp";
      return {
        id,
        default_base_url: endpoint.base_url,
        // Octos 3.0 stores the key with the route; keyless local endpoints do not require one.
        env: keyless ? "" : `${id.toUpperCase()}_API_KEY`,
        models: (Array.isArray(provider.default_models)
          ? provider.default_models
          : []
        )
          .filter((model): model is string => !!text(model))
          .map((model) => ({ id: model, endpoints: [endpoint] })),
      };
    }),
  };
}

function effectiveProvider(params: {
  selection: { family_id: string; route: { api_type?: string } };
}): string {
  const apiType = text(params.selection.route.api_type);
  if (apiType) return apiType;
  return params.selection.family_id;
}

/** Explicit IDs win. A new label at a shared endpoint identifies a distinct route. */
export function savedRoute(
  models: NextProfileModels | null,
  routeId: string,
  match?: { provider?: string; baseUrl?: string; label?: string },
) {
  if (!models) return null;
  const byId = models.routes.find((route) => route.id === routeId);
  if (byId) return byId;
  if (!match?.provider) return null;
  const provider = match.provider.trim().toLowerCase();
  const label = match.label?.trim();
  const baseUrl = (match.baseUrl ?? "").trim().replace(/\/+$/, "");
  return (
    models.routes.find((route) => {
      if (route.provider.trim().toLowerCase() !== provider) return false;
      if (label && label !== route.label.trim()) return false;
      if (!baseUrl) return false;
      return route.base_url.trim().replace(/\/+$/, "") === baseUrl;
    }) ?? null
  );
}

/** `profile/llm/test` and `fetch_models` take the same provider probe. */
export function probeParams(
  params: LlmProvisionParams | LlmFetchModelsParams,
  saved: NextRoute | null,
) {
  const { route } = params.selection;
  return {
    ...(saved ? { id: saved.id } : {}),
    ...(params.profile_id ? { profile_id: params.profile_id } : {}),
    provider: effectiveProvider(params),
    ...(route.base_url ? { base_url: route.base_url } : {}),
    ...(params.api_key ? { api_key: params.api_key } : {}),
  };
}

export function testFromNext(
  value: unknown,
  profileId: string,
): LlmTestResult | null {
  if (!isRecord(value) || typeof value.ok !== "boolean") return null;
  const message = text(value.message);
  if (value.ok)
    return { profile_id: profileId, applied: true, message: message || "OK" };
  const status =
    typeof value.status_code === "number" ? `HTTP ${value.status_code}` : "";
  const error = message || status || "The provider did not answer.";
  return { profile_id: profileId, applied: false, message: error, error };
}

export function fetchFromNext(
  value: unknown,
  params: LlmFetchModelsParams,
): LlmFetchModelsResult | null {
  if (!isRecord(value) || typeof value.ok !== "boolean") return null;
  const models = Array.isArray(value.models)
    ? value.models.filter((model): model is string => !!text(model))
    : [];
  return {
    profile_id: params.profile_id ?? "",
    family_id: params.selection.family_id,
    models,
    ...(value.ok
      ? {}
      : { reason: text(value.message) || "provider_unavailable" }),
  };
}

/** A route keeps its key when none is sent; models are the whole new list. */
export function upsertParams(
  params: LlmProvisionParams,
  saved: NextRoute | null,
  models: string[],
) {
  const { route } = params.selection;
  const provider = effectiveProvider(params);
  return {
    ...(saved ? { id: saved.id } : {}),
    ...(params.profile_id ? { profile_id: params.profile_id } : {}),
    provider,
    label: route.label || saved?.label || provider,
    ...(route.base_url ? { base_url: route.base_url } : {}),
    ...(params.api_key ? { api_key: params.api_key } : {}),
    models,
    // Adding a backup model onto an existing default route must not demote it.
    is_default:
      params.set_primary === true
        ? true
        : (saved?.is_default ?? params.set_primary !== false),
  };
}
