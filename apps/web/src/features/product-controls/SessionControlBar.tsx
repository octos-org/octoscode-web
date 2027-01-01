/**
 * Session composer controls adapted from DeepSeek Harness' PermissionSelect,
 * ModelSelect, and InputBar at revision
 * b150a551b8d465e31e418e1b2eaf5e79bbb7d28e.
 * Copyright (c) 2026 DeepSeek, MIT License. See THIRD_PARTY_NOTICES.md.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import {
  modelSelectionIntent,
  permissionSelectionIntent,
} from "./selection-policy.ts";
import type {
  ControlState,
  ModelControlLabels,
  ModelProviderGroup,
  ModelSelection,
  PermissionControlLabels,
  PermissionRiskCopy,
  SessionPermissionOption,
} from "./types.ts";
import styles from "./SessionControlBar.module.css";
import {
  CheckIcon,
  ChevronDownIcon,
  EyeIcon,
  GlobeIcon,
  PencilIcon,
  ShieldIcon,
} from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { ErrorNotice } from "../error/ErrorNotice.tsx";

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <ChevronDownIcon className={open ? styles.chevronOpen : styles.chevron} />
  );
}

export interface PermissionControlProps {
  state: ControlState;
  options: readonly SessionPermissionOption[];
  selectedId: string | null;
  /** Resolve a failed session default by explicitly accepting the current preset. */
  allowReselect?: boolean;
  locked: boolean;
  labels: PermissionControlLabels;
  riskCopy: PermissionRiskCopy;
  onSelect: (option: SessionPermissionOption) => void;
  onRetry?: () => void;
}

export interface ModelControlProps {
  state: ControlState;
  groups: readonly ModelProviderGroup[];
  selected: ModelSelection | null;
  locked: boolean;
  labels: ModelControlLabels;
  onSelect: (selection: ModelSelection) => void;
  onRetry?: () => void;
}

interface RuntimeModelControlProps {
  label: string | null;
  pendingProfileDefault?: string | undefined;
  onOpenSettings: () => void;
}

interface SessionControlBarBaseProps {
  ariaLabel: string;
  /** Null means the server did not advertise the permission capability. */
  permission: PermissionControlProps | null;
}

/**
 * The composer has one model seat. A server-effective runtime projection and
 * a true Session model selector are mutually exclusive product contracts.
 */
export type SessionControlBarProps = SessionControlBarBaseProps &
  (
    | {
        model: ModelControlProps;
        runtimeModel?: null | undefined;
      }
    | {
        model: null;
        /** Server-effective model; profile-scoped mutation lives in Settings. */
        runtimeModel?: RuntimeModelControlProps | null | undefined;
      }
  );

export function useOutsideDismiss(
  open: boolean,
  rootRef: RefObject<HTMLElement | null>,
  onDismiss: () => void,
) {
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        dismissRef.current();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open, rootRef]);
}

function permissionName(option: SessionPermissionOption): string {
  return `${option.modeLabel} · ${option.networkLabel}`;
}

interface PermissionMenuProps extends Omit<
  PermissionControlProps,
  "riskCopy" | "onSelect"
> {
  menuId: string;
  onChoose: (option: SessionPermissionOption) => void;
}

/** Exported for isolated rendering and accessibility tests. */
function PermissionMenu({
  menuId,
  state,
  options,
  selectedId,
  locked,
  labels,
  onChoose,
  onRetry,
}: PermissionMenuProps) {
  const t = useUiText();
  return (
    <div
      id={menuId}
      className={`${styles.menu} ${styles.composerMenu}`}
      role="menu"
      aria-label={labels.menu}
      aria-busy={state.status === "loading"}
    >
      {state.status === "loading" ? (
        <div className={styles.status}>{labels.loading}</div>
      ) : null}
      {state.status === "unavailable" ? (
        <div className={styles.status}>{labels.unavailable}</div>
      ) : null}
      {state.status === "error" ? (
        <ControlError
          title={t("Permissions could not be read or changed.")}
          message={state.message}
          retryLabel={labels.retry}
          {...(onRetry ? { onRetry } : {})}
        />
      ) : null}
      <div className={styles.options}>
        {options.map((option) => {
          const selected = option.id === selectedId;
          const name = permissionName(option);
          return (
            <button
              key={option.id}
              type="button"
              className={styles.option}
              role="menuitemradio"
              aria-checked={selected}
              data-mode={option.mode}
              data-network={option.network}
              disabled={
                locked ||
                state.status === "unavailable" ||
                state.status === "loading"
              }
              onClick={() => onChoose(option)}
            >
              <span
                className={
                  option.risk === "dangerous"
                    ? `${styles.optionIcon} ${styles.danger}`
                    : styles.optionIcon
                }
              >
                {option.risk === "dangerous" ? (
                  <ShieldIcon dangerous />
                ) : option.mode === "read_only" ? (
                  <EyeIcon />
                ) : (
                  <PencilIcon />
                )}
              </span>
              <span className={styles.optionCopy}>
                <span className={styles.optionNameRow}>
                  <span className={styles.optionName}>{name}</span>
                  {option.isDefault ? (
                    <span className={styles.optionDefault}>{t("Default")}</span>
                  ) : null}
                </span>
                {option.description ? (
                  <span className={styles.optionDescription}>
                    {t(option.description)}
                  </span>
                ) : null}
              </span>
              <span className={styles.optionCheck}>
                {selected ? <CheckIcon /> : null}
              </span>
            </button>
          );
        })}
      </div>
      {state.status === "ready" && options.length === 0 ? (
        <div className={styles.status}>{labels.empty}</div>
      ) : null}
    </div>
  );
}

interface RiskDialogProps {
  option: SessionPermissionOption;
  copy: PermissionRiskCopy;
  acknowledged: boolean;
  locked: boolean;
  onAcknowledgedChange: (value: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Confirmation is a separate blocking surface, never a menu-row side effect. */
function PermissionRiskDialog({
  option,
  copy,
  acknowledged,
  locked,
  onAcknowledgedChange,
  onCancel,
  onConfirm,
}: RiskDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  return (
    <ModalSurface
      backdropClassName={styles.dialogBackdrop ?? ""}
      dialogClassName={styles.dialog ?? ""}
      labelledBy={titleId}
      describedBy={descriptionId}
      closeOnBackdrop
      onEscape={onCancel}
    >
      <div className={styles.dialogHeader}>
        <span className={styles.dialogWarning}>
          <ShieldIcon dangerous />
        </span>
        <h2 id={titleId}>{copy.title}</h2>
      </div>
      <p id={descriptionId} className={styles.dialogDescription}>
        {copy.description}
      </p>
      <dl className={styles.riskSummary}>
        <div>
          <dt>{copy.accessLabel}</dt>
          <dd>{option.modeLabel}</dd>
        </div>
        <div>
          <dt>{copy.networkLabel}</dt>
          <dd>{option.networkLabel}</dd>
        </div>
      </dl>
      <label className={styles.acknowledgement}>
        <input
          type="checkbox"
          checked={acknowledged}
          disabled={locked}
          onChange={(event) =>
            onAcknowledgedChange(event.currentTarget.checked)
          }
        />
        <span>{copy.acknowledgement}</span>
      </label>
      {!acknowledged && copy.hint ? (
        <p className={styles.dialogHint}>{copy.hint}</p>
      ) : null}
      <div className={styles.dialogActions}>
        <button
          type="button"
          className={styles.secondaryAction}
          onClick={onCancel}
        >
          {copy.cancel}
        </button>
        <button
          type="button"
          className={styles.dangerAction}
          disabled={locked || !acknowledged}
          onClick={onConfirm}
        >
          {copy.confirm}
        </button>
      </div>
    </ModalSurface>
  );
}

export function PermissionControl(props: PermissionControlProps) {
  const { state, options, selectedId, locked, labels, riskCopy, onSelect } =
    props;
  const t = useUiText();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<SessionPermissionOption | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [optimisticNetwork, setOptimisticNetwork] = useState<
    "allow" | "deny" | null
  >(null);
  const lastDenyOptionRef = useRef<SessionPermissionOption | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const current = options.find((option) => option.id === selectedId);
  const unavailable = state.status === "unavailable";
  const loading = state.status === "loading";
  // A failed change locks further writes, but its error and re-read action
  // must remain reachable from the same menu.
  const canRetry = state.status === "error" && props.onRetry !== undefined;
  const triggerDisabled =
    (locked && !canRetry) || unavailable || (loading && current === undefined);

  // Remember the last offline preset so toggling Network ON -> OFF restores
  // the user's exact previous file access mode (e.g. Read-only vs Write).
  useEffect(() => {
    if (current && current.network === "deny") {
      lastDenyOptionRef.current = current;
    }
    setOptimisticNetwork(null);
  }, [current?.id, state.status]);

  const allowOption =
    options.find(
      (o) => o.mode === current?.mode && o.network === "allow",
    ) ?? options.find((o) => o.network === "allow");
  const denyOption =
    options.find((o) => o.mode === current?.mode && o.network === "deny") ??
    (lastDenyOptionRef.current &&
    options.some((o) => o.id === lastDenyOptionRef.current?.id)
      ? lastDenyOptionRef.current
      : undefined) ??
    options.find((o) => o.mode === "workspace_write" && o.network === "deny") ??
    options.find((o) => o.network === "deny");
  const hasNetworkSwitch = Boolean(allowOption && denyOption);
  const effectiveNetwork =
    optimisticNetwork ?? current?.network ?? "deny";
  const networkOn = effectiveNetwork === "allow";

  // When the dedicated Network switch is visible beside the mode pill, keep the
  // mode trigger crisp ("Write" / "Read only" / "Full access") without repeating
  // "· Network blocked".
  const label =
    current !== undefined
      ? hasNetworkSwitch
        ? current.modeLabel
        : permissionName(current)
      : loading
        ? labels.loading
        : unavailable
          ? labels.unavailable
          : labels.select;

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) queueMicrotask(() => triggerRef.current?.focus());
  };
  useOutsideDismiss(open, rootRef, closeMenu);

  useEffect(() => {
    if (!locked && !unavailable) return;
    setOpen(false);
    setPending(null);
    setAcknowledged(false);
  }, [locked, unavailable]);

  // A choice unmounts the menu, and saving it disables the trigger for a
  // moment. Keep focus in this control meanwhile and hand it back to the
  // trigger once it is usable again, unless the user has moved on.
  const refocusRef = useRef(false);
  useEffect(() => {
    if (!refocusRef.current || open || pending) return;
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      !rootRef.current?.contains(active)
    ) {
      refocusRef.current = false;
    } else if (triggerDisabled) {
      rootRef.current?.focus();
    } else {
      refocusRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open, pending, triggerDisabled]);

  const choose = (option: SessionPermissionOption) => {
    const intent = permissionSelectionIntent(
      option,
      props.allowReselect ? null : selectedId,
      locked,
    );
    // Before the item unmounts, so the risk dialog also returns focus here.
    triggerRef.current?.focus();
    refocusRef.current = true;
    closeMenu();
    if (intent.kind === "confirm" || intent.kind === "select") {
      onSelect(intent.option);
    }
  };

  const toggleNetwork = () => {
    if (locked || unavailable || loading) return;
    const target = networkOn ? denyOption : allowOption;
    if (!target || target.id === selectedId) return;
    setOptimisticNetwork(target.network);
    onSelect(target);
  };

  const closeConfirmation = () => {
    setAcknowledged(false);
    setPending(null);
  };

  return (
    <>
      <div className={styles.permissionCluster}>
        <span className={styles.clusterDivider} aria-hidden="true" />
        {hasNetworkSwitch ? (
          <button
            type="button"
            role="switch"
            aria-checked={networkOn}
            aria-label={networkOn ? t("Turn off network") : t("Turn on network")}
            data-tip={
              networkOn
                ? `${t("Network allowed")} · ${t("Turn off network")}`
                : `${t("Network blocked")} · ${t("Turn on network")}`
            }
            data-tip-side="top"
            data-network-on={networkOn ? "true" : "false"}
            className={styles.networkToggle}
            disabled={locked || unavailable || (loading && !current)}
            onClick={toggleNetwork}
          >
            <GlobeIcon size={13} className={styles.networkGlobe} />
            <span className={styles.networkLabel}>{t("Web")}</span>
            <span className={styles.networkTrack} aria-hidden="true">
              <span className={styles.networkThumb} />
            </span>
          </button>
        ) : null}

        <div
          ref={rootRef}
          className={styles.control}
          tabIndex={-1}
          onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
            if (event.key !== "Escape" || !open) return;
            event.preventDefault();
            closeMenu(true);
          }}
        >
          <button
            ref={triggerRef}
            type="button"
            className={`${styles.trigger} ${styles.permissionTrigger}`}
            aria-label={`${labels.menu}: ${label}`}
            data-tip={
              current
                ? `${labels.menu}: ${permissionName(current)}`
                : `${labels.menu}: ${label}`
            }
            data-tip-side="top"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={open ? menuId : undefined}
            disabled={triggerDisabled}
            onClick={() => setOpen((value) => !value)}
          >
            <span
              className={
                current?.risk === "dangerous"
                  ? `${styles.triggerIcon} ${styles.shieldWarn}`
                  : styles.triggerIcon
              }
            >
              <ShieldIcon dangerous={current?.risk === "dangerous"} />
            </span>
            <span className={styles.triggerLabel}>{label}</span>
            {state.status === "error" ? (
              <span className={styles.errorDot} aria-hidden />
            ) : null}
            <ChevronIcon open={open} />
          </button>
          {open ? (
            <PermissionMenu
              state={state}
              options={options}
              selectedId={selectedId}
              locked={locked}
              labels={labels}
              menuId={menuId}
              onChoose={choose}
              {...(props.onRetry ? { onRetry: props.onRetry } : {})}
            />
          ) : null}
        </div>
      </div>
      {pending ? (
        <PermissionRiskDialog
          option={pending}
          copy={riskCopy}
          acknowledged={acknowledged}
          locked={locked}
          onAcknowledgedChange={setAcknowledged}
          onCancel={closeConfirmation}
          onConfirm={() => {
            if (!acknowledged || locked) return;
            const option = pending;
            closeConfirmation();
            onSelect(option);
          }}
        />
      ) : null}
    </>
  );
}

interface ModelMenuProps extends Omit<ModelControlProps, "onSelect"> {
  menuId: string;
  footer?: ReactNode;
  /** One line above the list, e.g. what choosing a model changes. */
  note?: string | undefined;
  className?: string | undefined;
  onChoose: (
    providerId: string,
    model: ModelProviderGroup["models"][number],
  ) => void;
}

/** Exported grouped catalog surface; disabled entries remain explainable. */
export function ModelMenu({
  menuId,
  footer,
  note,
  className = styles.modelMenu,
  state,
  groups,
  selected,
  locked,
  labels,
  onChoose,
  onRetry,
}: ModelMenuProps) {
  const t = useUiText();
  const count = groups.reduce((total, group) => total + group.models.length, 0);
  return (
    <div
      id={menuId}
      className={`${styles.menu} ${className}`}
      role="menu"
      aria-label={labels.menu}
      aria-busy={state.status === "loading"}
    >
      {note ? <p className={styles.status}>{note}</p> : null}
      {state.status === "loading" ? (
        <div className={styles.status}>{labels.loading}</div>
      ) : null}
      {state.status === "unavailable" ? (
        <div className={styles.status}>{labels.unavailable}</div>
      ) : null}
      {state.status === "error" ? (
        <ControlError
          title={t("Models could not be read or changed.")}
          message={state.message}
          retryLabel={labels.retry}
          {...(onRetry ? { onRetry } : {})}
        />
      ) : null}
      <div className={styles.modelGroups}>
        {groups.map((group) => {
          const headingId = `${menuId}-${group.id}`;
          return (
            <section
              key={group.id}
              className={styles.modelGroup}
              role="group"
              aria-labelledby={headingId}
            >
              <div id={headingId} className={styles.groupTitle}>
                {group.name}
              </div>
              {group.models.map((model) => {
                const selectedModel =
                  selected?.providerId === group.id &&
                  selected.modelId === model.id;
                const unavailableCopy = model.available
                  ? null
                  : model.unavailableReason;
                return (
                  <button
                    key={model.id}
                    type="button"
                    className={styles.option}
                    role="menuitemradio"
                    aria-checked={selectedModel}
                    disabled={
                      locked ||
                      state.status === "unavailable" ||
                      !model.available
                    }
                    onClick={() => onChoose(group.id, model)}
                  >
                    <span className={styles.optionCopy}>
                      <span className={styles.optionName}>{model.name}</span>
                      {model.description || unavailableCopy ? (
                        <span className={styles.optionDescription}>
                          {unavailableCopy ?? model.description}
                        </span>
                      ) : null}
                      {model.facts?.length ? (
                        <span className={styles.optionFacts} data-model-facts>
                          {model.facts.map((fact) => (
                            <span key={fact}>{fact}</span>
                          ))}
                        </span>
                      ) : null}
                    </span>
                    <span className={styles.optionCheck}>
                      {selectedModel ? <CheckIcon /> : null}
                    </span>
                  </button>
                );
              })}
            </section>
          );
        })}
      </div>
      {state.status === "ready" && count === 0 ? (
        <div className={styles.status}>{labels.empty}</div>
      ) : null}
      {footer}
    </div>
  );
}

export function ModelControl(props: ModelControlProps) {
  const { state, groups, selected, locked, labels, onSelect } = props;
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const current = groups
    .find((group) => group.id === selected?.providerId)
    ?.models.find((model) => model.id === selected?.modelId);
  const unavailable = state.status === "unavailable";
  const triggerLabel =
    current?.name ??
    (state.status === "loading"
      ? labels.loading
      : unavailable
        ? labels.unavailable
        : labels.select);

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) queueMicrotask(() => triggerRef.current?.focus());
  };
  useOutsideDismiss(open, rootRef, closeMenu);

  useEffect(() => {
    if (!locked && !unavailable) return;
    setOpen(false);
  }, [locked, unavailable]);

  const choose = (
    providerId: string,
    model: ModelProviderGroup["models"][number],
  ) => {
    const intent = modelSelectionIntent(providerId, model, selected, locked);
    if (intent.kind === "none") return;
    closeMenu(true);
    onSelect(intent.selection);
  };

  return (
    <div
      ref={rootRef}
      className={styles.control}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== "Escape" || !open) return;
        event.preventDefault();
        closeMenu(true);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-label={`${labels.menu}: ${triggerLabel}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={locked || unavailable}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={styles.triggerLabel}>{triggerLabel}</span>
        {state.status === "error" ? (
          <span className={styles.errorDot} aria-hidden />
        ) : null}
        <ChevronIcon open={open} />
      </button>
      {open ? (
        <ModelMenu
          state={state}
          groups={groups}
          selected={selected}
          locked={locked}
          labels={labels}
          menuId={menuId}
          onChoose={choose}
          {...(props.onRetry ? { onRetry: props.onRetry } : {})}
        />
      ) : null}
    </div>
  );
}

interface ControlErrorProps {
  title: string;
  message: string;
  retryLabel: string;
  onRetry?: () => void;
}

/** N90: what could not be read, with the server's words under its details. */
function ControlError({
  title,
  message,
  retryLabel,
  onRetry,
}: ControlErrorProps) {
  return (
    <ErrorNotice
      compact
      className={styles.error}
      title={title}
      error={message}
      retryLabel={retryLabel}
      onRetry={onRetry}
    />
  );
}

/**
 * Stable composer row: permissions occupy the left seat and the model occupies
 * the right seat. Missing capabilities remove their seat instead of exposing
 * a dead product control.
 */
export function SessionControlBar({
  ariaLabel,
  permission,
  model,
  runtimeModel = null,
}: SessionControlBarProps) {
  const t = useUiText();
  if (permission === null && model === null && runtimeModel === null)
    return null;
  const runtimeLabel = runtimeModel?.label?.trim() || "not reported";
  const pendingRestartCopy = runtimeModel?.pendingProfileDefault
    ? ` Profile default ${runtimeModel.pendingProfileDefault} is pending an Octos restart.`
    : "";
  return (
    <div className={styles.bar} role="toolbar" aria-label={ariaLabel}>
      {permission ? (
        <div className={styles.leftSeat} data-control-seat="permission">
          <PermissionControl {...permission} />
        </div>
      ) : null}
      {runtimeModel || model ? (
        <div className={styles.rightSeat} data-control-seat="model">
          {runtimeModel ? (
            <button
              type="button"
              className={styles.trigger}
              aria-label={t("Runtime model: {value0}.{value1} Open Settings.", {
                value0: String(runtimeLabel),
                value1: String(pendingRestartCopy),
              })}
              aria-haspopup="dialog"
              title={t("The model reported by this Session runtime.")}
              onClick={runtimeModel.onOpenSettings}
            >
              <span className={styles.triggerLabel}>
                {runtimeLabel === "not reported"
                  ? t("Runtime not reported")
                  : runtimeLabel}
              </span>
              {runtimeModel.pendingProfileDefault ? (
                <span
                  className={styles.pendingDot}
                  title={t(
                    "Profile default {value0} is pending an Octos restart",
                    { value0: String(runtimeModel.pendingProfileDefault) },
                  )}
                  aria-hidden="true"
                />
              ) : null}
            </button>
          ) : model ? (
            <ModelControl {...model} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
