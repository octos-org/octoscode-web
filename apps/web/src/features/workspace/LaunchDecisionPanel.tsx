import type { LocalModelClient } from "../models/LocalModelPicker.tsx";
import type { LaunchRuntimeState } from "./launch-model.ts";
import { OnboardingPanel } from "../onboarding/OnboardingPanel.tsx";
import type {
  OnboardingRuntimeState,
  OnboardingSubmission,
} from "../onboarding/use-onboarding.ts";
import { useUiText } from "../preferences/ui-text.tsx";

interface LaunchDecisionPanelProps {
  state: LaunchRuntimeState;
  onboarding: OnboardingRuntimeState;
  localModelClient?: LocalModelClient | null;
  error?: string | null;
  onSubmitOnboarding: (submission: OnboardingSubmission) => void;
  onRetryOnboarding: () => void;
  onChooseProfile: (profileId: string) => void;
  onCancel: () => void;
  /** Folder-swap recovery when the chosen folder is reserved for Chat. */
  onChangeFolder: () => void;
}

export function LaunchDecisionPanel({
  state,
  onboarding,
  localModelClient = null,
  error = null,
  onSubmitOnboarding,
  onRetryOnboarding,
  onChooseProfile,
  onCancel,
  onChangeFolder,
}: LaunchDecisionPanelProps) {
  const t = useUiText();
  const decision = state.decision;
  if (!decision) return null;
  const opening = state.phase === "opening";

  if (decision.decision === "no_profile") {
    return (
      <>
        {error && !onboarding.error ? (
          <p className="launch-error" role="alert">
            {error}
          </p>
        ) : null}
        <OnboardingPanel
          localModelClient={localModelClient}
          state={onboarding}
          onSubmit={onSubmitOnboarding}
          onRetry={onRetryOnboarding}
          onCancel={onCancel}
          onChangeFolder={onChangeFolder}
        />
      </>
    );
  }

  if (decision.decision !== "cross_profile") return null;
  const resolvedProfile = decision.resolved_profile;
  if (!resolvedProfile) return null;

  return (
    <section
      className="launch-decision"
      role="dialog"
      aria-labelledby="launch-decision-title"
    >
      <span className="eyebrow">{t("Workspace launch")}</span>
      <h2 id="launch-decision-title">{t("Choose this workspace’s profile")}</h2>
      <p>
        {t(
          "This folder is known to more than one profile. Choose which profile should own the new Session.",
        )}
      </p>
      {state.cwd ? <code>{state.cwd}</code> : null}
      {error ? (
        <p className="launch-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="launch-profile-list">
        <button
          type="button"
          autoFocus
          disabled={opening}
          onClick={() => onChooseProfile(resolvedProfile)}
        >
          <strong>
            {t("Start") + " "}
            {resolvedProfile}
            {" " + t("here")}
          </strong>
          <small>
            {t("Create this profile’s coding conversation in the folder")}
          </small>
        </button>
        {decision.existing_profiles.map((profile) => (
          <button
            type="button"
            disabled={opening}
            key={profile}
            onClick={() => onChooseProfile(profile)}
          >
            <strong>
              {t("Start new session with") + " "}
              {profile}
            </strong>
            <small>{t("Use this existing profile for a new Session")}</small>
          </button>
        ))}
      </div>
      <div className="launch-actions">
        <span>
          {opening ? t("Opening durable session…") : t("Server decision")}
        </span>
        <button
          className="button button-ghost"
          type="button"
          disabled={opening}
          onClick={onCancel}
        >
          {t("Cancel")}
        </button>
      </div>
    </section>
  );
}
