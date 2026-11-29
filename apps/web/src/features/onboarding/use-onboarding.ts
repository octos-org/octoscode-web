import type { LocalModelChoice } from "../models/local-model-route.ts";
import { useRef, useState } from "react";
import {
  APPUI_ONBOARDING_METHODS,
  LOCAL_MODELS_METHOD,
  supportsMethod,
  type LlmCatalogResult,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { RequestGate } from "../async/request-gate.ts";
import { errorMessage } from "../../shared/errors.ts";
import {
  isChatWorkspaceReservedError,
  launchFailureMessage,
} from "../session/launch-failure.ts";

const REQUIRED_METHODS = Object.values(APPUI_ONBOARDING_METHODS);

export type OnboardingPhase =
  | "idle"
  | "loading_catalog"
  | "ready"
  | "creating_profile"
  | "testing_provider"
  | "saving_provider"
  | "opening_session";

export interface OnboardingRuntimeState {
  phase: OnboardingPhase;
  supported: boolean;
  catalog: LlmCatalogResult | null;
  createdProfileId: string | null;
  error: string | null;
  /** Typed cause of `error`; "chat_workspace_reserved" unlocks folder-swap recovery. */
  errorKind: string | null;
}

export interface OnboardingSubmission {
  localModel?: LocalModelChoice;
  profileId: string;
  profileName: string;
  makeDefault: boolean;
  familyId: string;
  modelId: string;
  routeId: string;
  baseUrl?: string;
  apiKey: string;
}

interface UseOnboardingOptions {
  client: () => OctosUiClient | null;
  capabilities: () => UiProtocolCapabilities | undefined;
  onConfigured: (profileId: string, client: OctosUiClient) => Promise<void>;
}

export interface CreatedProfileBinding {
  requestedId: string;
  profileId: string;
}

const EMPTY_ONBOARDING: OnboardingRuntimeState = {
  phase: "idle",
  supported: false,
  catalog: null,
  createdProfileId: null,
  error: null,
  errorKind: null,
};

export function useOnboarding(options: UseOnboardingOptions) {
  const requestsRef = useRef(new RequestGate());
  const createdProfileRef = useRef<CreatedProfileBinding | null>(null);
  const submissionActiveRef = useRef(false);
  const [state, setState] = useState<OnboardingRuntimeState>(EMPTY_ONBOARDING);

  const reset = () => {
    requestsRef.current.invalidate();
    createdProfileRef.current = null;
    submissionActiveRef.current = false;
    setState(EMPTY_ONBOARDING);
  };

  const prepare = async () => {
    const client = options.client();
    const capabilities = options.capabilities();
    const generation = requestsRef.current.begin();
    createdProfileRef.current = null;

    if (
      !client ||
      REQUIRED_METHODS.some((method) => !supportsMethod(capabilities, method))
    ) {
      setState(EMPTY_ONBOARDING);
      return;
    }

    setState({
      phase: "loading_catalog",
      supported: true,
      catalog: null,
      createdProfileId: null,
      error: null,
      errorKind: null,
    });
    try {
      const catalog = await client.getLlmCatalog();
      if (
        !requestsRef.current.isCurrent(generation) ||
        options.client() !== client
      ) {
        return;
      }
      setState({
        phase: "ready",
        supported: true,
        catalog,
        createdProfileId: null,
        error: null,
        errorKind: null,
      });
    } catch (reason) {
      if (
        !requestsRef.current.isCurrent(generation) ||
        options.client() !== client
      ) {
        return;
      }
      setState({
        phase: "ready",
        supported: true,
        catalog: null,
        createdProfileId: null,
        error: errorMessage(reason),
        errorKind: null,
      });
    }
  };

  const submit = async (submission: OnboardingSubmission) => {
    const client = options.client();
    const catalog = state.catalog;
    if (
      !client ||
      !state.supported ||
      !catalog ||
      state.phase !== "ready" ||
      submissionActiveRef.current
    ) {
      return;
    }
    const generation = requestsRef.current.begin();
    submissionActiveRef.current = true;

    const apiKey = submission.apiKey.trim();
    try {
      if (
        submission.localModel &&
        !supportsMethod(options.capabilities(), LOCAL_MODELS_METHOD)
      )
        throw new Error(
          "Local model discovery is no longer available on this connection.",
        );
      const { submitOnboarding } = await import("./onboarding-submission.ts");
      const isCurrent = () =>
        requestsRef.current.isCurrent(generation) &&
        options.client() === client;
      if (!isCurrent()) return;
      await submitOnboarding({
        client,
        catalog,
        submission,
        binding: createdProfileRef,
        setState,
        isCurrent,
        onConfigured: options.onConfigured,
      });
    } catch (reason) {
      if (
        !requestsRef.current.isCurrent(generation) ||
        options.client() !== client
      ) {
        return;
      }
      setState((current) => ({
        ...current,
        phase: "ready",
        createdProfileId: createdProfileRef.current?.profileId ?? null,
        error: redactSecret(launchFailureMessage(reason), apiKey),
        errorKind: isChatWorkspaceReservedError(reason)
          ? "chat_workspace_reserved"
          : null,
      }));
    } finally {
      if (requestsRef.current.isCurrent(generation)) {
        submissionActiveRef.current = false;
      }
    }
  };

  return { state, prepare, reset, submit };
}

function redactSecret(message: string, secret: string): string {
  const redacted = secret ? message.replaceAll(secret, "[redacted]") : message;
  return redacted.slice(0, 1_000);
}
