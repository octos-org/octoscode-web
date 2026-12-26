import { localModelSelection } from "../models/local-model-route.ts";
import type { Dispatch, SetStateAction } from "react";
import type {
  LlmCatalogResult,
  LlmSelection,
  OctosUiClient,
} from "@octos-org/octoscode-client";
import type {
  CreatedProfileBinding,
  OnboardingRuntimeState,
  OnboardingSubmission,
} from "./use-onboarding.ts";

export const OFFICIAL_ROUTE = "__official__";
export const CUSTOM_OPENAI_ROUTE = "__custom_openai__";
const KEYLESS_CORE_PROBE = "octoscode-web-keyless-probe";

interface OnboardingSubmissionContext {
  client: OctosUiClient;
  catalog: LlmCatalogResult;
  submission: OnboardingSubmission;
  binding: { current: CreatedProfileBinding | null };
  setState: Dispatch<SetStateAction<OnboardingRuntimeState>>;
  isCurrent: () => boolean;
  onConfigured: (profileId: string, client: OctosUiClient) => Promise<void>;
}

/** Loaded with setup; an already-configured session never needs provisioning. */
export async function submitOnboarding({
  client,
  catalog,
  submission,
  binding,
  setState,
  isCurrent,
  onConfigured,
}: OnboardingSubmissionContext): Promise<void> {
  const profileId = submission.profileId.trim();
  const profileName = submission.profileName.trim();
  const apiKey = submission.apiKey.trim();
  const selection = submission.localModel
    ? localModelSelection(submission.localModel)
    : selectionFromCatalog(catalog, submission);
  // A custom endpoint (a local server, a gateway that adds its own key) may
  // need no key at all.
  const requiresApiKey =
    Boolean(selection.route.api_key_env) &&
    submission.routeId !== CUSTOM_OPENAI_ROUTE;
  if (!profileId || !profileName || (requiresApiKey && !apiKey)) {
    throw new Error(
      requiresApiKey
        ? "Profile ID, profile name, and API key are required."
        : "Profile ID and profile name are required.",
    );
  }
  // v2.0.3-rc.9 asks for a non-empty test value even when its registry
  // marks the family keyless (octos#2123). An empty key env means upsert
  // never persists this non-secret compatibility probe. A custom endpoint
  // left without a key sends it too: Core cannot build a family that needs a
  // key without one, and keeps it under the family's key env, which only that
  // endpoint (which needs none) ever receives.
  const wireApiKey = submission.localModel
    ? undefined
    : apiKey || KEYLESS_CORE_PROBE;
  let createdProfile = binding.current;
  if (!createdProfile) {
    setState((current) => ({
      ...current,
      phase: "creating_profile",
      error: null,
      errorKind: null,
    }));
    const created = await client.createLocalProfile({
      requested_id: profileId,
      name: profileName,
      username: "",
      email: "",
      make_default: submission.makeDefault,
    });
    if (!isCurrent()) {
      return;
    }
    createdProfile = {
      requestedId: profileId,
      profileId: created.profile_id,
    };
    binding.current = createdProfile;
    setState((current) => ({
      ...current,
      createdProfileId: created.profile_id,
    }));
  } else if (createdProfile.requestedId !== profileId) {
    throw new Error(
      `Profile ${createdProfile.profileId} was already created. Reconnect to choose another identity.`,
    );
  }
  const createdProfileId = createdProfile.profileId;

  setState((current) => ({
    ...current,
    phase: "testing_provider",
    error: null,
    errorKind: null,
  }));
  const tested = await client.testLlmProfile({
    profile_id: createdProfileId,
    selection,
    ...(wireApiKey ? { api_key: wireApiKey } : {}),
  });
  if (!isCurrent()) {
    return;
  }
  if (
    tested.profile_id !== createdProfileId ||
    !tested.applied ||
    tested.error
  ) {
    throw new Error(
      tested.error || tested.message || "The provider test did not pass.",
    );
  }

  setState((current) => ({
    ...current,
    phase: "saving_provider",
    error: null,
    errorKind: null,
  }));
  const saved = await client.upsertLlmProfile({
    profile_id: createdProfileId,
    selection,
    ...(wireApiKey ? { api_key: wireApiKey } : {}),
    set_primary: true,
  });
  if (!isCurrent()) {
    return;
  }
  if (saved.profile_id !== createdProfileId || !saved.applied) {
    throw new Error("The server did not apply the tested provider.");
  }

  setState((current) => ({
    ...current,
    phase: "opening_session",
    error: null,
    errorKind: null,
  }));
  await onConfigured(createdProfileId, client);
}

function selectionFromCatalog(
  catalog: LlmCatalogResult,
  selection: Pick<
    OnboardingSubmission,
    "familyId" | "modelId" | "routeId" | "baseUrl"
  >,
): LlmSelection {
  const family = catalog.families.find(
    (candidate) => candidate.id === selection.familyId,
  );
  const model = family?.models.find(
    (candidate) => candidate.id === selection.modelId,
  );
  if (!family || !model) {
    throw new Error("The selected provider or model is no longer advertised.");
  }
  if (selection.routeId === OFFICIAL_ROUTE) {
    return {
      family_id: family.id,
      model_id: model.id,
      route: {
        route_id: family.id,
        label: family.id === "oasp" ? "OASP" : "Official API",
        api_key_env: family.env,
        api_type: family.id === "oasp" ? "oasp" : "openai",
      },
    };
  }
  if (selection.routeId === CUSTOM_OPENAI_ROUTE) {
    const baseUrl = selection.baseUrl?.trim() ?? "";
    const isOasp = family.id === "oasp";
    const isUnixOasp =
      isOasp && baseUrl.startsWith("unix://") && baseUrl.length > 7;
    if (!isUnixOasp) {
      let parsed: URL;
      try {
        parsed = new URL(baseUrl);
      } catch {
        throw new Error("Enter a complete custom endpoint URL.");
      }
      const allowedScheme =
        parsed.protocol === "http:" ||
        parsed.protocol === "https:" ||
        (isOasp && (parsed.protocol === "ws:" || parsed.protocol === "wss:"));
      if (
        !allowedScheme ||
        parsed.username ||
        parsed.password ||
        parsed.search ||
        parsed.hash
      ) {
        throw new Error(
          isOasp
            ? "Enter an OASP ws(s)://, http(s)://, or unix:// endpoint without credentials or query parameters."
            : "Enter an HTTP(S) endpoint without credentials or query parameters.",
        );
      }
    }
    return {
      family_id: family.id,
      model_id: model.id,
      route: {
        route_id: isOasp ? "custom-oasp" : "custom-openai",
        label: isOasp ? "Custom OASP" : "Custom OpenAI-compatible",
        base_url: baseUrl,
        api_key_env: family.env,
        api_type: isOasp ? "oasp" : "openai",
      },
    };
  }
  const endpoint = model.endpoints.find(
    (candidate) => candidate.id === selection.routeId,
  );
  if (!endpoint) {
    throw new Error("The selected provider route is no longer advertised.");
  }
  return {
    family_id: family.id,
    model_id: model.id,
    route: {
      route_id: endpoint.id,
      ...(endpoint.label ? { label: endpoint.label } : {}),
      ...(endpoint.base_url ? { base_url: endpoint.base_url } : {}),
      api_key_env: endpoint.api_key_env ?? family.env,
      api_type: endpoint.api_type ?? "openai",
    },
  };
}
