import {
  LocalModelPicker,
  type LocalModelClient,
} from "../models/LocalModelPicker.tsx";
import {
  localModelSelection,
  type LocalModelChoice,
} from "../models/local-model-route.ts";
import { useEffect, useRef } from "react";
import type { UiProtocolCapabilities } from "@octos-org/octospace-client/protocol";
import type { ModelSettingsClient } from "../models/model-settings.ts";
import { useModelSettings } from "../models/use-model-settings.ts";
import {
  ModelManagementSection,
  type ConfiguredModelProvider,
  type ModelProviderDraft,
  type ModelProviderSaveRequest,
} from "./ModelManagementSection.tsx";
import {
  modelSettingsDeleteTarget,
  modelSettingsDraftFromProvider,
  projectModelManagement,
} from "./model-management-projection.ts";

export interface ModelManagementSettingsProps {
  client: ModelSettingsClient | null;
  localModelClient?: LocalModelClient | null;
  profileId: string;
  capabilities: UiProtocolCapabilities | undefined;
  profileDefaultKey: string;
  locked: boolean;
  onConfiguredModelsChange: () => Promise<void>;
}

/** Lazy product adapter that keeps Models-only projection out of initial JS. */
export function ModelManagementSettings({
  localModelClient,
  client,
  profileId,
  capabilities,
  profileDefaultKey,
  locked,
  onConfiguredModelsChange,
}: ModelManagementSettingsProps) {
  const management = useModelSettings({
    client: () => client,
    profileId: () => profileId,
  });
  const { configureCapabilities, reset, refresh } = management;
  // With no session yet, the 3.0 server scopes an omitted profile to the caller.
  const canReadProfile = Boolean(client && (profileId || client.isSlim));

  useEffect(() => {
    configureCapabilities(capabilities);
    if (canReadProfile) void refresh();
    return reset;
  }, [
    canReadProfile,
    capabilities,
    client,
    configureCapabilities,
    profileId,
    refresh,
    reset,
  ]);
  // A new Profile default changes which provider is primary, so re-read the
  // configuration, but in place: the projection keeps the known providers on
  // screen while it loads. Resetting here blanked the section to "Loading
  // model providers…" after every model choice.
  const profileDefaultKeyRef = useRef(profileDefaultKey);
  useEffect(() => {
    if (profileDefaultKeyRef.current === profileDefaultKey) return;
    profileDefaultKeyRef.current = profileDefaultKey;
    if (canReadProfile) void refresh();
  }, [canReadProfile, profileDefaultKey, profileId, refresh]);

  const state = management.state;
  const projection = projectModelManagement(state);
  const operationCapabilities = state.capabilities;
  const viewState = canReadProfile
    ? projection.state
    : {
        status: "unavailable" as const,
        message: "Octos did not identify an active Profile for model settings.",
      };

  const testProvider = async (draft: ModelProviderDraft) => {
    const result = await management.test(
      modelSettingsDraftFromProvider(draft, false),
      draft.apiKey,
    );
    if (!result?.applied || result.error) {
      // Already redacted; shown under Technical details.
      throw new Error(
        result?.error || result?.message || "The provider test did not pass.",
      );
    }
  };

  const fetchProviderModels = async (draft: ModelProviderDraft) => {
    const result = await management.fetchModels(
      modelSettingsDraftFromProvider(draft, false),
      draft.apiKey,
    );
    if (!result) throw new Error("The provider model catalog was unavailable.");
    if (result.reason && !result.models.length) throw new Error(result.reason);
    return result.models.map((id) => ({ id }));
  };

  const saveProvider = async (
    request: ModelProviderSaveRequest,
    local = false,
  ) => {
    const existing = request.providerId
      ? projection.providers.find(
          (provider) => provider.id === request.providerId,
        )
      : null;
    const configuration = state.configuration;
    if (!configuration) {
      throw new Error("The active Profile configuration is not authoritative.");
    }
    const setPrimary =
      existing?.primary === true ||
      (configuration.primary === null && configuration.fallbacks.length === 0);
    const result = await management.save(
      modelSettingsDraftFromProvider(request.draft, setPrimary),
      request.draft.apiKey,
    );
    if (!result?.mutation.applied) {
      throw new Error(
        local
          ? "Check the local service and refresh Model settings before trying again."
          : "The provider configuration was not saved.",
      );
    }
    await onConfiguredModelsChange();
  };

  async function saveLocal(choice: LocalModelChoice) {
    const selection = localModelSelection(choice);
    const route = selection.route;
    if (
      projection.providers.some(
        (provider) =>
          provider.familyId === selection.family_id &&
          provider.modelId === selection.model_id &&
          provider.route.id === route.route_id,
      )
    ) {
      throw new Error(
        "This model is already configured. Edit it in Model settings.",
      );
    }
    await saveProvider(
      {
        mode: "add",
        draft: {
          familyId: selection.family_id,
          modelId: selection.model_id,
          apiKey: "",
          route: {
            id: route.route_id,
            label: route.label ?? route.route_id,
            apiProtocol: route.api_type,
            baseUrl: route.base_url ?? "",
            apiKeyEnv: "",
          },
        },
      },
      true,
    );
  }

  const deleteProvider = async (provider: ConfiguredModelProvider) => {
    const result = await management.delete(modelSettingsDeleteTarget(provider));
    if (!result?.applied) {
      throw new Error("The provider configuration was not deleted.");
    }
    await onConfiguredModelsChange();
  };

  const localSetupAvailable =
    viewState.status === "ready" &&
    operationCapabilities.test &&
    operationCapabilities.save;
  return (
    <>
      {localModelClient && localSetupAvailable && (
        <LocalModelPicker
          client={localModelClient}
          disabled={locked || state.phase !== "idle"}
          onSave={saveLocal}
        />
      )}
      <ModelManagementSection
        managedRoutes={client?.isSlim === true}
        state={viewState}
        providers={projection.providers}
        families={projection.families}
        apiProtocols={projection.apiProtocols}
        locked={locked || state.phase !== "idle"}
        onRetry={() => void management.refresh()}
        {...(operationCapabilities.test
          ? { onTestConnection: testProvider }
          : {})}
        {...(operationCapabilities.fetchModels
          ? { onFetchAvailableModels: fetchProviderModels }
          : {})}
        {...(operationCapabilities.test && operationCapabilities.save
          ? { onSave: saveProvider }
          : {})}
        {...(operationCapabilities.delete ? { onDelete: deleteProvider } : {})}
      />
    </>
  );
}
