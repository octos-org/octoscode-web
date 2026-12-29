/**
 * Provider-grouped settings treatment adapted from DeepSeek Harness' Models
 * section at revision b150a551b8d465e31e418e1b2eaf5e79bbb7d28e.
 * Copyright (c) 2026 DeepSeek. MIT License; see THIRD_PARTY_NOTICES.md.
 */
import type {
  ControlState,
  ModelProviderGroup,
  ModelSelection,
} from "../product-controls/types.ts";
import styles from "./ProductSettings.module.css";
import { CheckIcon, RefreshIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";

type ModelsCapabilityState = ControlState;

export interface ModelsSettingsContentProps {
  state: ModelsCapabilityState;
  groups: readonly ModelProviderGroup[];
  selected: ModelSelection | null;
  sessionModel: string | null;
  route: string | undefined;
  restartRequired: boolean;
  selectionEnabled: boolean;
  locked: boolean;
  onRefresh: () => void;
  onSelect: (selection: ModelSelection) => void;
}

function isSelected(
  providerId: string,
  modelId: string,
  selected: ModelSelection | null,
): boolean {
  return selected?.providerId === providerId && selected.modelId === modelId;
}

/**
 * Controlled Models-settings slot. Capability state and model identity are
 * projections supplied by the product adapter, never discovered here.
 */
export function ModelsSettingsContent({
  state,
  groups,
  selected,
  sessionModel,
  route,
  restartRequired,
  selectionEnabled,
  locked,
  onRefresh,
  onSelect,
}: ModelsSettingsContentProps) {
  const t = useUiText();
  const ready = state.status === "ready";
  const empty = ready && groups.every((group) => group.models.length === 0);
  const selectedName = groups
    .find((group) => group.id === selected?.providerId)
    ?.models.find((model) => model.id === selected?.modelId)?.name;

  return (
    <div
      className={styles.modelsSection}
      data-product-settings="models"
      aria-busy={state.status === "loading"}
    >
      <div className={styles.sectionHeading}>
        <div className={styles.headingCopy}>
          <h2 className={styles.sectionTitle} data-setting="profile-model">
            {t("Profile model")}
          </h2>
          <p className={styles.sectionIntro}>
            {t(
              "All sessions using this profile follow the selected model from their next turn, unless they specify a model.",
            )}
          </p>
        </div>
        {ready ? (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={locked}
            onClick={onRefresh}
          >
            <RefreshIcon size={14} />
            {t("Refresh")}
          </button>
        ) : null}
      </div>

      {ready &&
      (sessionModel ||
        (selectedName &&
          (groups.length > 1 || groups[0]?.models.length !== 1))) ? (
        <div className={styles.modelTruth}>
          {selectedName ? (
            <span>
              <strong>{t("Profile default")}</strong>
              {selectedName}
            </span>
          ) : null}
          {route ? (
            <span>
              <strong>{t("Provider route")}</strong>
              {route}
            </span>
          ) : null}
          {sessionModel ? (
            <span>
              <strong>{t("Session override")}</strong>
              {sessionModel}
            </span>
          ) : null}
        </div>
      ) : null}

      {restartRequired ? (
        <div className={styles.restartNotice} role="status">
          {t("Profile default is") + " "}
          {selectedName ?? t("saved")}
          {t(". This Octos process is still serving") + " "}
          {t("its current runtime model")}
          {t(". Restart Octos to apply the new default.")}
        </div>
      ) : null}

      {state.status === "unavailable" ? (
        <div className={styles.emptyState}>
          {t("This Octos server does not advertise profile model management.")}
        </div>
      ) : null}

      {state.status === "loading" ? (
        <div className={styles.emptyState} role="status">
          {t("Loading models…")}
        </div>
      ) : null}

      {state.status === "error" ? (
        <div className={styles.errorState} role="alert">
          <span>{state.message}</span>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={locked}
            onClick={onRefresh}
          >
            {t("Try again")}
          </button>
        </div>
      ) : null}

      {empty ? (
        <div className={styles.emptyState}>
          {t("No models are configured for this profile.")}
        </div>
      ) : null}

      {ready && !empty && !selectionEnabled ? (
        <div className={styles.emptyState}>
          {t("Profile defaults are read-only on this server.")}
        </div>
      ) : null}

      {ready && !empty ? (
        <div
          className={styles.providerList}
          role={selectionEnabled ? "radiogroup" : "group"}
          aria-label={
            selectionEnabled
              ? t("Profile default model")
              : t("Configured profile models")
          }
        >
          {groups.map((group) => (
            <section className={styles.providerCard} key={group.id}>
              <h3 className={styles.providerName}>{group.name}</h3>
              <div className={styles.modelList}>
                {group.models.map((model) => {
                  const checked = isSelected(group.id, model.id, selected);
                  const disabled = locked || !model.available;
                  const className = checked
                    ? `${styles.modelRow} ${styles.modelSelected}`
                    : styles.modelRow;
                  const content = (
                    <>
                      <span className={styles.modelCopy}>
                        <span className={styles.modelName}>{model.name}</span>
                        {model.description || model.unavailableReason ? (
                          <span className={styles.modelDescription}>
                            {model.available
                              ? model.description
                              : model.unavailableReason}
                          </span>
                        ) : null}
                      </span>
                      <span className={styles.modelCheck}>
                        {checked ? <CheckIcon /> : null}
                      </span>
                    </>
                  );
                  return selectionEnabled ? (
                    <button
                      key={model.id}
                      type="button"
                      className={className}
                      role="radio"
                      aria-checked={checked}
                      disabled={disabled}
                      onClick={() => {
                        if (!checked && !disabled) {
                          onSelect({ providerId: group.id, modelId: model.id });
                        }
                      }}
                    >
                      {content}
                    </button>
                  ) : (
                    <div
                      key={model.id}
                      className={`${className} ${styles.modelReadOnly}`}
                      data-profile-default={checked ? "true" : undefined}
                      aria-disabled={!model.available || undefined}
                    >
                      {content}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : null}
    </div>
  );
}
