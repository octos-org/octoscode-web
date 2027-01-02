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
import { modelSelectionIntent } from "./selection-policy.ts";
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
  ShieldIcon,
} from "../../ui/Icon.tsx";
import { RotaryArcDial, type RotaryDialStop } from "../../ui/RotaryArcDial.tsx";
import dialStyles from "../../ui/RotaryArcDial.module.css";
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
  /** True while a user-initiated switch is confirming with the server (keeps dial open). */
  busy?: boolean | undefined;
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

/** Qualifier for models sharing a display name across routes/providers. */
function modelRouteQualifier(
  groups: readonly ModelProviderGroup[],
  group: ModelProviderGroup,
  model: ModelProviderGroup["models"][number],
): string | null {
  const sameNameCount = groups.reduce(
    (total, item) =>
      total + item.models.filter((entry) => entry.name === model.name).length,
    0,
  );
  if (sameNameCount < 2) return null;
  const detail = model.description?.trim();
  if (detail && detail !== model.name) return detail;
  if (group.name !== model.name) return group.name;
  return group.id !== model.name ? group.id : null;
}

/** Trigger label for the selected model, qualified when names collide. */
export function modelTriggerDisplayLabel(
  groups: readonly ModelProviderGroup[],
  selected: ModelSelection | null,
): string | null {
  const group = groups.find((item) => item.id === selected?.providerId);
  const model = group?.models.find((entry) => entry.id === selected?.modelId);
  if (!group || !model) return null;
  const qualifier = modelRouteQualifier(groups, group, model);
  return qualifier ? `${model.name} · ${qualifier}` : model.name;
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

const ACCESS_MODE_RANK: Record<SessionPermissionOption["mode"], number> = {
  read_only: 0,
  workspace_write: 1,
  danger_full_access: 2,
};

function sortPermissionDialOptions(
  options: readonly SessionPermissionOption[],
): SessionPermissionOption[] {
  return [...options].sort((a, b) => {
    const modeDiff = ACCESS_MODE_RANK[a.mode] - ACCESS_MODE_RANK[b.mode];
    if (modeDiff !== 0) return modeDiff;
    return (a.network === "allow" ? 1 : 0) - (b.network === "allow" ? 1 : 0);
  });
}

function permissionDialStopMeta(
  option: SessionPermissionOption,
  hasBothWriteWeb: boolean,
  t: (key: string) => string,
): Omit<RotaryDialStop, "id"> {
  if (option.mode === "read_only") {
    return option.network === "allow"
      ? {
          rimLabel: t("Web"),
          title: t("Read only · Web"),
          hint: t("Read files · Web enabled"),
          accent: "#10b981",
          lit: true,
        }
      : {
          rimLabel: t("Read only"),
          title: t("Read only"),
          hint: t("Read only · Offline"),
          accent: "#64748b",
          lit: false,
        };
  }
  if (option.mode === "workspace_write") {
    return option.network === "allow"
      ? {
          rimLabel: hasBothWriteWeb ? t("Write + Web") : t("Web"),
          title: t("Web"),
          hint: t("Workspace · Web enabled"),
          accent: "#10b981",
          lit: true,
        }
      : {
          rimLabel: t("Write"),
          title: t("Write"),
          hint: t("Edit workspace · Offline"),
          accent: "#3b82f6",
          lit: true,
        };
  }
  return option.network === "allow"
    ? {
        rimLabel: t("Web"),
        title: t("Web"),
        hint: t("Full access · Online"),
        accent: "#10b981",
        lit: true,
      }
    : {
        rimLabel: t("Full access"),
        title: t("Full access"),
        hint: t("Full access · Offline"),
        accent: "#d97706",
        lit: true,
      };
}

/**
 * Unified Web & Access control using the exact same hover-blooming 180°
 * semicircular `RotaryArcDial` as Thinking effort:
 * - Hover to bloom the semicircle dial (`只读 180° → 写入 90° apex → 联网 0°`)
 *   and drag/click/scroll directly with zero confirmation modal.
 * - Click the trigger directly for an instant 1-tap toggle between Web ON/OFF.
 * - Fixed compact trigger width guarantees zero composer horizontal/vertical shift.
 */
export function PermissionControl(props: PermissionControlProps) {
  const { state, options, selectedId, locked, busy = false, labels, onSelect } =
    props;
  const t = useUiText();
  const [optimisticId, setOptimisticId] = useState<string | null>(null);
  const lastOfflineIdRef = useRef<string | null>(null);

  const ordered = sortPermissionDialOptions(options);
  const effectiveId = optimisticId ?? selectedId;
  const activeIdx = ordered.findIndex((o) => o.id === effectiveId);
  const current =
    (activeIdx >= 0 ? ordered[activeIdx] : undefined) ??
    ordered.find((o) => o.id === selectedId);
  const unavailable = state.status === "unavailable";
  const loading = state.status === "loading";
  const canRetry = state.status === "error" && props.onRetry !== undefined;
  const isBusy = busy || optimisticId !== null;
  // Keep dial open & crisp while an optimistic switch confirms with the server.
  const triggerDisabled =
    (locked && !canRetry && optimisticId === null) ||
    unavailable ||
    (loading && current === undefined);

  useEffect(() => {
    const confirmed = options.find((o) => o.id === selectedId);
    if (confirmed && confirmed.network === "deny") {
      lastOfflineIdRef.current = confirmed.id;
    }
    if (!busy) setOptimisticId(null);
  }, [selectedId, state.status, options, busy]);

  const applyOption = (target: SessionPermissionOption | undefined) => {
    if (!target || locked || busy || unavailable || loading) return;
    if (target.id === effectiveId && !props.allowReselect) return;
    setOptimisticId(target.id);
    onSelect(target);
  };

  const allowOption =
    ordered.find((o) => o.mode === current?.mode && o.network === "allow") ??
    ordered.find((o) => o.network === "allow");
  const denyOption =
    ordered.find((o) => o.mode === current?.mode && o.network === "deny") ??
    ordered.find((o) => o.id === lastOfflineIdRef.current) ??
    ordered.find(
      (o) => o.mode === "workspace_write" && o.network === "deny",
    ) ??
    ordered.find((o) => o.network === "deny");

  const hasBothWriteWeb =
    ordered.some((o) => o.mode === "workspace_write" && o.network === "allow") &&
    ordered.some((o) => o.mode === "danger_full_access" && o.network === "allow");

  const stops: RotaryDialStop[] = ordered.map((opt) => ({
    id: opt.id,
    ...permissionDialStopMeta(opt, hasBothWriteWeb, t),
  }));

  const isOnline = current?.network === "allow";
  const triggerText =
    current !== undefined
      ? isOnline
        ? t("Web")
        : current.mode === "read_only"
          ? t("Read only")
          : current.mode === "workspace_write"
            ? t("Write")
            : t("Full access")
      : loading
        ? labels.loading
        : unavailable
          ? labels.unavailable
          : labels.select;

  const triggerTier = isOnline
    ? "online"
    : current?.mode === "read_only"
      ? "readonly"
      : current?.mode === "danger_full_access"
        ? "full"
        : "write";

  const tipCopy = current
    ? `${labels.menu}: ${permissionName(current)}`
    : `${labels.menu}: ${triggerText}`;

  const directToggle =
    allowOption && denyOption
      ? () => applyOption(isOnline ? denyOption : allowOption)
      : undefined;

  return (
    <div className={styles.permissionCluster}>
      <RotaryArcDial
        ariaLabel={labels.menu}
        stops={stops}
        activeIndex={activeIdx}
        gradient={["#38bdf8", "#3b82f6", "#10b981"]}
        disabled={triggerDisabled}
        busy={isBusy}
        commitOnRelease
        triggerClassName={styles.accessDialTrigger ?? ""}
        triggerAriaLabel={tipCopy}
        triggerDataTip={tipCopy}
        triggerDataAttrs={{
          "data-access-tier": triggerTier,
          "data-network-on": isOnline ? "true" : "false",
          "data-dial-tinted":
            isOnline || current?.mode === "danger_full_access"
              ? "true"
              : undefined,
        }}
        onTriggerClick={directToggle}
        triggerContent={
          <>
            <span className={styles.accessDialIcon}>
              {isOnline ? (
                <GlobeIcon size={14} />
              ) : current?.mode === "read_only" ? (
                <EyeIcon size={14} />
              ) : (
                <ShieldIcon dangerous={current?.risk === "dangerous"} />
              )}
            </span>
            <span className={styles.accessDialLabel}>{triggerText}</span>
            {state.status === "error" ? (
              <span className={styles.errorDot} aria-hidden />
            ) : null}
          </>
        }
        onSelectIndex={(idx) => applyOption(ordered[idx])}
        baseFooter={
          state.status === "error" && props.onRetry ? (
            <button
              type="button"
              className={dialStyles.basePill}
              onClick={props.onRetry}
            >
              {labels.retry}
            </button>
          ) : undefined
        }
      />
    </div>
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
                const qualifier = modelRouteQualifier(groups, group, model);
                const secondaryCopy =
                  (model.available ? null : model.unavailableReason) ??
                  (model.description && model.description !== qualifier
                    ? model.description
                    : undefined);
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
                      <span className={styles.optionName}>
                        {qualifier
                          ? `${model.name} · ${qualifier}`
                          : model.name}
                      </span>
                      {secondaryCopy ? (
                        <span className={styles.optionDescription}>
                          {secondaryCopy}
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
  const unavailable = state.status === "unavailable";
  const triggerLabel =
    modelTriggerDisplayLabel(groups, selected) ??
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
