import {
  LocalModelPicker,
  type LocalModelClient,
} from "../models/LocalModelPicker.tsx";
import {
  localModelSelection,
  type LocalModelChoice,
} from "../models/local-model-route.ts";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  type OnboardingRuntimeState,
  type OnboardingSubmission,
} from "./use-onboarding.ts";
import {
  CUSTOM_OPENAI_ROUTE,
  OFFICIAL_ROUTE,
} from "./onboarding-submission.ts";
import {
  onboardingErrorGuidance,
  orderedProviderFamilies,
  providerPresentation,
  providerKeyGuide,
  recognizeProviderFromKey,
  type CatalogFamily,
} from "./provider-presentation.ts";
import { modelCapabilityLabels } from "../composer-bar/model-facts.ts";
import styles from "./OnboardingPanel.module.css";
import { useUiText } from "../preferences/ui-text.tsx";

interface OnboardingPanelProps {
  localModelClient?: LocalModelClient | null;
  state: OnboardingRuntimeState;
  onSubmit: (submission: OnboardingSubmission) => void;
  onRetry: () => void;
  onCancel: () => void;
  /** Folder-swap recovery when the chosen folder is reserved for Chat. */
  onChangeFolder: () => void;
}

export function OnboardingPanel({
  localModelClient,
  state,
  onSubmit,
  onRetry,
  onCancel,
  onChangeFolder,
}: OnboardingPanelProps) {
  const t = useUiText();
  const families = useMemo(
    () => (state.catalog ? orderedProviderFamilies(state.catalog) : []),
    [state.catalog],
  );
  const initialFamily = families[0];
  const [step, setStep] = useState<"service" | "connect">("service");
  const [profileId, setProfileId] = useState("coding");
  const [profileName, setProfileName] = useState("Coding");
  const [makeDefault, setMakeDefault] = useState(true);
  const [familyId, setFamilyId] = useState(initialFamily?.id ?? "");
  const [modelId, setModelId] = useState(initialFamily?.models[0]?.id ?? "");
  const [localModel, setLocalModel] = useState<LocalModelChoice | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [customEndpoint, setCustomEndpoint] = useState(false);
  const [baseUrl, setBaseUrl] = useState("");

  const family = families.find((candidate) => candidate.id === familyId);
  const models = family?.models ?? [];
  const listedModel = customEndpoint
    ? undefined
    : models.find((model) => model.id === modelId);
  const requiresApiKey = !localModel && Boolean(family?.env);
  const keyGuide = family ? providerKeyGuide(family.id) : null;
  const recognizedFamily = recognizeProviderFromKey(apiKey);
  const recognitionHint =
    recognizedFamily && recognizedFamily !== familyId
      ? providerPresentation(recognizedFamily).name
      : null;
  const provider = providerPresentation(familyId);

  useEffect(() => {
    if (!families.length) return;
    const nextFamily = families.find((candidate) => candidate.id === familyId)
      ? familyId
      : (families[0]?.id ?? "");
    const nextModels =
      families.find((candidate) => candidate.id === nextFamily)?.models ?? [];
    const nextModel = nextModels.find((candidate) => candidate.id === modelId)
      ? modelId
      : (nextModels[0]?.id ?? "");
    setFamilyId(nextFamily);
    setModelId(nextModel);
  }, [state.catalog]);

  useEffect(() => {
    if (state.phase === "opening_session") setApiKey("");
  }, [state.phase]);

  useEffect(() => {
    if (!requiresApiKey) setApiKey("");
  }, [requiresApiKey]);

  const busy = state.phase !== "ready";
  const routeId = customEndpoint ? CUSTOM_OPENAI_ROUTE : OFFICIAL_ROUTE;
  const customUrlValid =
    !customEndpoint || isHttpUrl(baseUrl, familyId === "oasp");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (step === "service") {
      if (localModel || (familyId && modelId)) setStep("connect");
      return;
    }
    onSubmit({
      profileId,
      profileName,
      makeDefault,
      familyId,
      modelId,
      routeId,
      baseUrl,
      apiKey: localModel ? "" : apiKey,
      ...(localModel ? { localModel } : {}),
    });
  };
  const status = onboardingStatus(state.phase);
  const recommendedFamilies = families.slice(0, 6);
  const moreFamilies = families.slice(6);
  const renderProvider = (candidate: CatalogFamily) => {
    const presentation = providerPresentation(candidate.id);
    return (
      <label
        key={candidate.id}
        className={
          !localModel && candidate.id === familyId
            ? `${styles.provider} ${styles.selected}`
            : styles.provider
        }
      >
        <input
          type="radio"
          name="provider"
          value={candidate.id}
          checked={!localModel && candidate.id === familyId}
          onChange={() => {
            setLocalModel(null);
            setFamilyId(candidate.id);
            setModelId(candidate.models[0]?.id ?? "");
            setCustomEndpoint(false);
            setBaseUrl("");
          }}
        />
        <span className={styles.providerText}>
          <strong>{t(presentation.name)}</strong>
          <small>{t(presentation.tag)}</small>
        </span>
      </label>
    );
  };

  return (
    <section
      className={`launch-decision ${styles.panel}`}
      role="dialog"
      aria-labelledby="launch-decision-title"
    >
      <span className="eyebrow">{t("Octoscode setup")}</span>
      <h2 id="launch-decision-title">{t("Set up your coding assistant")}</h2>
      <p>
        {t(
          "Choose a model service, connect it, and start coding in two steps.",
        )}
      </p>

      {!state.supported ? (
        <OnboardingFallback onCancel={onCancel} />
      ) : state.phase === "loading_catalog" ? (
        <div className={styles.progress} role="status">
          <span aria-hidden="true" />
          {t("Loading model providers from your server…")}
        </div>
      ) : !state.catalog || !families.length ? (
        <div className={styles.failure} role="alert">
          <strong>{t("Model setup could not be loaded")}</strong>
          <span>
            {state.error ?? t("The server returned an invalid catalog.")}
          </span>
          <div className={`launch-actions ${styles.actions}`}>
            <button className="button" type="button" onClick={onRetry}>
              {t("Retry")}
            </button>
            <button
              className="button button-ghost"
              type="button"
              onClick={onCancel}
            >
              {t("Disconnect")}
            </button>
          </div>
        </div>
      ) : (
        <form className={styles.form} onSubmit={submit}>
          <p className={styles.step}>
            {step === "service"
              ? t("Step 1 of 2 · Model service")
              : t("Step 2 of 2 · Connect")}
          </p>
          {step === "service" ? (
            <>
              <fieldset className={styles.providerGroup} disabled={busy}>
                <legend>{t("Choose a provider")}</legend>
                <div className={styles.providers}>
                  {recommendedFamilies.map(renderProvider)}
                </div>
                {moreFamilies.length ? (
                  <details className={styles.moreProviders}>
                    <summary>{t("More providers")}</summary>
                    <div className={styles.providers}>
                      {moreFamilies.map(renderProvider)}
                    </div>
                  </details>
                ) : null}
              </fieldset>
              {!localModel && (
                <>
                  <label className={styles.modelField}>
                    <span>{t("Model")}</span>
                    {models.length ? (
                      <select
                        name="model"
                        value={modelId}
                        disabled={busy}
                        onChange={(event) => setModelId(event.target.value)}
                      >
                        {models.map((candidate) => (
                          <option key={candidate.id} value={candidate.id}>
                            {candidate.id}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        name="model"
                        value={modelId}
                        disabled={busy}
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        onChange={(event) => setModelId(event.target.value)}
                      />
                    )}
                  </label>
                  <p className={styles.advancedHint}>
                    {modelCapabilityLabels(
                      {
                        vision: listedModel?.supports_vision,
                        tools: listedModel?.supports_tools,
                      },
                      t,
                    ).join(" · ")}
                  </p>
                </>
              )}
              {localModelClient && (
                <LocalModelPicker
                  client={localModelClient}
                  disabled={busy}
                  selectedModel={localModel}
                  onSelect={(choice) => {
                    setLocalModel(choice);
                    setApiKey("");
                    setCustomEndpoint(false);
                  }}
                />
              )}
              <details className={styles.advanced}>
                <summary>{t("Advanced")}</summary>
                <small className={styles.advancedHint}>
                  {t(
                    "The profile saves this connection under a name; the defaults work for most people.",
                  )}
                </small>
                <p>
                  {t(
                    "An ID and name are generated automatically. Change them only if needed.",
                  )}
                </p>
                <div className={`${styles.fields} ${styles.profileFields}`}>
                  <label>
                    <span>{t("Profile ID")}</span>
                    <input
                      name="profile-id"
                      value={profileId}
                      disabled={busy || Boolean(state.createdProfileId)}
                      autoComplete="off"
                      onChange={(event) => setProfileId(event.target.value)}
                    />
                  </label>
                  <label>
                    <span>{t("Profile name")}</span>
                    <input
                      name="profile-name"
                      value={profileName}
                      disabled={busy || Boolean(state.createdProfileId)}
                      autoComplete="off"
                      onChange={(event) => setProfileName(event.target.value)}
                    />
                  </label>
                </div>
                <label className={styles.checkbox}>
                  <input
                    type="checkbox"
                    checked={makeDefault}
                    disabled={busy || Boolean(state.createdProfileId)}
                    onChange={(event) => setMakeDefault(event.target.checked)}
                  />
                  <span>{t("Use as the default local profile")}</span>
                </label>
              </details>
            </>
          ) : (
            <>
              <div className={styles.selectionSummary}>
                <strong>
                  {localModel
                    ? localModelSelection(localModel).route.label
                    : t(provider.name)}
                </strong>
                <span>{localModel?.id ?? modelId}</span>
              </div>
              {requiresApiKey && keyGuide?.keyUrl ? (
                <div className={styles.keyGuide}>
                  <span>{t("Where to get the key")}</span>
                  <a
                    href={keyGuide.keyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.keyGuideLink}
                  >
                    {keyGuide.keyUrl.replace(/^https?:\/\//, "")}
                  </a>
                  <small>
                    {keyGuide.keySteps === "plan"
                      ? t(
                          "1. Open the plan page and subscribe · 2. Generate a key on the plan page · 3. Paste it below.",
                        )
                      : keyGuide.keySteps === "account"
                        ? t(
                            "1. Open the official guide · 2. Create credentials for your project · 3. Paste them below.",
                          )
                        : t(
                            "1. Open the key page and sign in · 2. Create a new key · 3. Paste it below.",
                          )}
                  </small>
                </div>
              ) : null}
              {keyGuide?.defaultBaseUrl && !localModel ? (
                <small className={styles.defaultBase}>
                  {t("Default address: {value0} · usually no need to change", {
                    value0: keyGuide.defaultBaseUrl,
                  })}
                </small>
              ) : null}
              {requiresApiKey || (familyId === "oasp" && !localModel) ? (
                <label className={styles.secret}>
                  <span>
                    {customEndpoint || familyId === "oasp"
                      ? t("API key (optional)")
                      : t("API key")}
                  </span>
                  <span className={styles.secretRow}>
                    <input
                      name="api-key"
                      type={showKey ? "text" : "password"}
                      value={apiKey}
                      disabled={busy}
                      autoComplete="new-password"
                      spellCheck={false}
                      onChange={(event) => setApiKey(event.target.value)}
                      onPaste={(event) => {
                        // T-0781: pasted keys often carry padding whitespace.
                        const text = event.clipboardData.getData("text");
                        setApiKey(text.trim());
                        event.preventDefault();
                      }}
                    />
                    <button
                      type="button"
                      className={styles.showKey}
                      disabled={busy}
                      aria-pressed={showKey}
                      onClick={() => setShowKey((value) => !value)}
                    >
                      {showKey ? t("Hide") : t("Show")}
                    </button>
                  </span>
                  {recognitionHint ? (
                    <small role="status">
                      {t(
                        "This looks like a key from {value0}; if it is not from {value1}, go back and pick its provider instead. Nothing was changed automatically.",
                        {
                          value0: recognitionHint,
                          value1: t(provider.name),
                        },
                      )}
                    </small>
                  ) : null}
                  <small>
                    {customEndpoint || familyId === "oasp"
                      ? t(
                          "Leave it empty if your endpoint needs no key. A key is sent only to your Octos server for test and save; never stored by this browser client.",
                        )
                      : t(
                          "Sent only to your Octos server for test and save; never stored by this browser client.",
                        )}
                  </small>
                </label>
              ) : localModel ? (
                <p className={styles.advancedHint}>
                  {localModelSelection(localModel).route.base_url}
                </p>
              ) : (
                <div className={styles.keyless} role="status">
                  <strong>{t("No API key required")}</strong>
                  <span>
                    {t(provider.name)}
                    {" " + t("is marked keyless by the Octos catalog.")}
                  </span>
                </div>
              )}
              {!localModel && (
                <label className={styles.checkbox}>
                  <input
                    type="checkbox"
                    checked={customEndpoint}
                    disabled={busy}
                    onChange={(event) =>
                      setCustomEndpoint(event.target.checked)
                    }
                  />
                  <span>
                    {familyId === "oasp"
                      ? t("Use a custom OASP endpoint")
                      : t("Use a custom OpenAI-compatible endpoint")}
                  </span>
                </label>
              )}
              {customEndpoint ? (
                <>
                  {familyId === "oasp" ? (
                    <div
                      className={styles.oaspPresets}
                      role="group"
                      aria-label={t("OASP transport presets")}
                    >
                      <button
                        type="button"
                        className={styles.oaspPresetBtn}
                        aria-pressed={baseUrl.trim().startsWith("ws://")}
                        disabled={busy}
                        onClick={() =>
                          setBaseUrl("ws://127.0.0.1:8000/v1/oasp/ws")
                        }
                      >
                        {t("Local WS")}
                      </button>
                      <button
                        type="button"
                        className={styles.oaspPresetBtn}
                        aria-pressed={baseUrl.trim().startsWith("wss://")}
                        disabled={busy}
                        onClick={() =>
                          setBaseUrl("wss://oasp.example.com/v1/oasp/ws")
                        }
                      >
                        {t("TLS WSS")}
                      </button>
                      <button
                        type="button"
                        className={styles.oaspPresetBtn}
                        aria-pressed={baseUrl.trim().startsWith("unix://")}
                        disabled={busy}
                        onClick={() => setBaseUrl("unix:///var/run/oasp.sock")}
                      >
                        {t("Unix Socket")}
                      </button>
                    </div>
                  ) : null}
                  <label>
                    <span>
                      {familyId === "oasp"
                        ? t("Custom OASP endpoint URL")
                        : t("Custom OpenAI-compatible base URL")}
                    </span>
                    <input
                      name="base-url"
                      type={familyId === "oasp" ? "text" : "url"}
                      inputMode="url"
                      value={baseUrl}
                      placeholder={
                        familyId === "oasp"
                          ? "ws://127.0.0.1:8000/v1/oasp/ws"
                          : "http://127.0.0.1:8080/v1"
                      }
                      disabled={busy}
                      autoComplete="off"
                      spellCheck={false}
                      onChange={(event) => setBaseUrl(event.target.value)}
                    />
                  </label>
                  {/* Sibling, not a label child: the field's accessible name
                      must stay exactly the span text (existing e2e contract). */}
                  <small className={styles.advancedHint}>
                    {familyId === "oasp"
                      ? t(
                          "Connect to a stateful OASP server over WebSocket (ws://, wss://), Unix socket (unix:///path/to/oasp.sock), or HTTP(S).",
                        )
                      : t(
                          "Required only for self-hosted or proxy services. Paste the http(s)://…/v1 address of your OpenAI-compatible service; the key above becomes optional if this endpoint needs none.",
                        )}
                  </small>
                </>
              ) : null}
              {state.createdProfileId ? (
                <div className={styles.recovery} role="status">
                  {t("Your settings are saved as profile") + " "}
                  <code>{state.createdProfileId}</code>
                  {" " +
                    t(
                      "in your Octos server. A retry only repeats provider test and save; it does not create it again.",
                    )}
                </div>
              ) : null}
              {state.error ? (
                <div className={styles.error} role="alert">
                  {(() => {
                    if (
                      localModel &&
                      state.errorKind !== "chat_workspace_reserved"
                    )
                      return (
                        <>
                          {t(
                            "Check that the local service is running and the model is still installed.",
                          )}
                          <details className={styles.errorDetails}>
                            <summary>{t("Technical details")}</summary>
                            <code>{state.error}</code>
                          </details>
                        </>
                      );
                    const guidance = onboardingErrorGuidance(state.error);
                    if (guidance === null) return <span>{t(state.error)}</span>;
                    const step =
                      guidance === "auth"
                        ? t(
                            "The key was rejected. Go back to the key page above, copy it again, and make sure there are no extra spaces.",
                          )
                        : guidance === "quota"
                          ? t(
                              "The provider says the account has no balance or no active plan. Recharge or subscribe on the provider's page, then retry.",
                            )
                          : t(
                              "The model server could not be reached. Check your network, or check the address you entered.",
                            );
                    return (
                      <>
                        <span>{step}</span>
                        <details className={styles.errorDetails}>
                          <summary>{t("Technical details")}</summary>
                          <code>{t(state.error)}</code>
                        </details>
                      </>
                    );
                  })()}
                  {state.errorKind === "chat_workspace_reserved" ? (
                    <>
                      <br />
                      <button
                        type="button"
                        className={styles.swapFolder}
                        onClick={onChangeFolder}
                      >
                        {t("Choose a different folder")}
                      </button>
                    </>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
          <div className={`launch-actions ${styles.actions}`}>
            <span>{t(status)}</span>
            <div>
              {step === "connect" ? (
                <button
                  className="button button-ghost"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setLocalModel(null);
                    setStep("service");
                  }}
                >
                  {t("Back")}
                </button>
              ) : null}
              <button
                className="button button-ghost"
                type="button"
                disabled={busy}
                onClick={onCancel}
              >
                {t("Disconnect")}
              </button>
              <button
                className="button button-primary"
                type="submit"
                aria-busy={busy || undefined}
                disabled={
                  busy ||
                  (!localModel && (!familyId || !modelId)) ||
                  (step === "connect" &&
                    ((requiresApiKey && !customEndpoint && !apiKey.trim()) ||
                      !customUrlValid))
                }
              >
                {step === "service"
                  ? t("Continue")
                  : busy
                    ? t("Working…")
                    : t("Test, save & open")}
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}

function isHttpUrl(value: string, allowOasp = false): boolean {
  const trimmed = value.trim();
  if (allowOasp && trimmed.startsWith("unix://") && trimmed.length > 7) {
    return true;
  }
  try {
    const url = new URL(trimmed);
    const allowedProtocol =
      url.protocol === "http:" ||
      url.protocol === "https:" ||
      (allowOasp && (url.protocol === "ws:" || url.protocol === "wss:"));
    return (
      allowedProtocol &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

function OnboardingFallback({ onCancel }: { onCancel: () => void }) {
  const t = useUiText();
  return (
    <div className={styles.failure}>
      <strong>{t("This server cannot onboard from the Web")}</strong>
      <span>
        {t("Run the setup on the server, then reconnect this workspace.")}
      </span>
      <code>octos init</code>
      <span>
        {t(
          "For a server you run on this machine, restart it with `octos serve --solo` instead and finish setup here.",
        )}
      </span>
      <div className={`launch-actions ${styles.actions}`}>
        <button className="button" type="button" autoFocus onClick={onCancel}>
          {t("Disconnect")}
        </button>
      </div>
    </div>
  );
}

function onboardingStatus(phase: OnboardingRuntimeState["phase"]): string {
  switch (phase) {
    case "creating_profile":
      return "Creating your workspace profile";
    case "testing_provider":
      return "Testing the connection";
    case "saving_provider":
      return "Saving your provider";
    case "opening_session":
      return "Opening your coding session";
    default:
      return "";
  }
}
