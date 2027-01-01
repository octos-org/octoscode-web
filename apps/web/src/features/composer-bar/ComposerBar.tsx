import { useSkillsList, type SkillsLoad } from "../skills/use-skills-list.ts";
import {
  SkillActionsContent,
  useSkillActionsState,
  type SkillActionsStateProps,
} from "./SkillActionsChip.tsx";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type WheelEvent as ReactWheelEvent,
} from "react";
import type { InstalledSkill } from "@octos-org/octospace-client/skills";
import {
  ChevronDownIcon,
  FolderIcon,
  LinkIcon,
  PlusIcon,
  ArrowLeftIcon,
  FileIcon,
  UsageIcon,
  StarIcon,
} from "../../ui/Icon.tsx";
import { svgProps } from "../../ui/svg-props.ts";
import {
  ModelMenu,
  useOutsideDismiss,
  type ModelControlProps,
} from "../product-controls/SessionControlBar.tsx";
import controlStyles from "../product-controls/SessionControlBar.module.css";
import { useUiText } from "../preferences/ui-text.tsx";
import { REASONING_CHOICES, type ReasoningEffort } from "../reasoning/model.ts";
import { usePreferences } from "../preferences/preferences.tsx";
import {
  formatTokenCount,
  formatUsd,
  type SessionUsage,
} from "./session-usage.ts";
import type { DraftEstimate } from "./draft-estimate.ts";
import styles from "./ComposerBar.module.css";

/**
 * The composer's settings row: where the next message runs (folder), who
 * answers (model), how much to reason, what it may do, and which skills to use.
 * Every chip shows its current value and is a plain button or menu button.
 */
export function ComposerSettingsRow({ children }: { children: ReactNode }) {
  const t = useUiText();
  return (
    <div className={styles.row} role="group" aria-label={t("Message settings")}>
      {children}
    </div>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <ChevronDownIcon
      size={12}
      className={open ? controlStyles.chevronOpen : controlStyles.chevron}
    />
  );
}

/** Popover plumbing shared by the chips: outside click and Escape close it. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) queueMicrotask(() => triggerRef.current?.focus());
  };
  useOutsideDismiss(open, rootRef, close);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  };
  return { open, setOpen, close, rootRef, triggerRef, onKeyDown };
}

/** Five monotonic intensity stops evenly spaced every 45° along the 180° arc:
 *  0 = Off (180°), 1 = Low (135°), 2 = Medium (90° apex), 3 = High (45°), 4 = Max (0°).
 *  Profile default (`value === undefined`) lives on a dedicated "Auto" reset pill below the readout. */
const DIAL_CHOICES = REASONING_CHOICES.slice(1); // none, low, medium, high, max
const DIAL_STOPS = DIAL_CHOICES.length; // 5 stops: 180°, 135°, 90°, 45°, 0°
const DIAL_CX = 134;
const DIAL_CY = 114;
const DIAL_R = 70;
const DIAL_LABEL_R = 100;
const DIAL_VIEW_W = 268;
const DIAL_VIEW_H = 132;

function stopIndexToRad(step: number): number {
  const clamped = Math.max(0, Math.min(DIAL_STOPS - 1, step));
  return Math.PI * (1 - clamped / (DIAL_STOPS - 1));
}

function polarPoint(cx: number, cy: number, r: number, rad: number) {
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

/** Accent color for each monotonic stop (0 = Off .. 4 = Max). */
const STOP_ACCENT: readonly string[] = [
  "#64748b", // Off
  "#0ea5e9", // Low
  "#6366f1", // Medium
  "#8b5cf6", // High
  "#a855f7", // Max
];

/** Short radial rim labels so EN ("Med", "Max") and ZH ("中", "最高") fit generously. */
const DIAL_SHORT_LABEL: Record<string, string> = {
  none: "Off",
  low: "Low",
  medium: "Med",
  high: "High",
  max: "Max",
};

/** Small live semicircular gauge icon inside the composer trigger button. */
function EffortDial({
  step,
  isDefault,
}: {
  step: number;
  isDefault: boolean;
}) {
  // Neutral centered 12-o'clock rest for Auto/Default; monotonic -90deg..+90deg when explicit.
  const deg = isDefault
    ? 0
    : -90 + (Math.max(0, Math.min(DIAL_STOPS - 1, step)) / (DIAL_STOPS - 1)) * 180;
  const active = !isDefault && step > 0;
  return (
    <svg {...svgProps(15, "0 0 16 16", styles.dial)}>
      <path
        d="M2.2 12a5.8 5.8 0 0 1 11.6 0"
        strokeWidth={1.55}
        opacity={active ? 0.3 : 0.7}
      />
      {active ? (
        <path
          d="M2.2 12a5.8 5.8 0 0 1 11.6 0"
          strokeWidth={1.8}
          strokeDasharray={18.22}
          strokeDashoffset={18.22 * (1 - step / (DIAL_STOPS - 1))}
          className={styles.dialMiniArc}
        />
      ) : null}
      <g
        className={styles.dialMiniNeedle}
        style={{ transform: `rotate(${deg}deg)` }}
      >
        <path d="M8 11.6V6.6" strokeWidth={1.6} />
      </g>
      <circle cx="8" cy="11.6" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * Hover-blooming semicircular rotary dial for Thinking effort.
 * Features 5 monotonic stops every 45° (`Off · Low · Med · High · Max`) with a
 * 90° apex center stop plus a dedicated Auto/Default reset pill at the base.
 * Hover to bloom; click any stop, drag continuously around the arc, scroll
 * with mouse wheel, or steer with arrow keys.
 */
export function EffortChip({
  value,
  onSelect,
}: {
  value: ReasoningEffort | undefined;
  onSelect: (value: ReasoningEffort | undefined) => void;
}) {
  const t = useUiText();
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragRad, setDragRad] = useState<number | null>(null);
  const [hoveredStop, setHoveredStop] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggingRef = useRef(false);
  const pinnedRef = useRef(false);
  const panelId = useId();
  const gradId = useId();

  const isDefault = value === undefined;
  const activeDialIdx = isDefault
    ? -1
    : Math.max(
        0,
        DIAL_CHOICES.findIndex((item) => item.value === value),
      );
  const defaultChoice = REASONING_CHOICES[0];
  const activeChoice = isDefault
    ? defaultChoice
    : (DIAL_CHOICES[activeDialIdx] ?? defaultChoice);

  // Preview follows hovered stop while hovering, active drag stop while dialing, else active selection.
  const dragStep =
    dragging && dragRad !== null
      ? Math.round((1 - dragRad / Math.PI) * (DIAL_STOPS - 1))
      : null;
  const previewDialIdx =
    dragStep !== null
      ? dragStep
      : hoveredStop !== null
        ? hoveredStop
        : activeDialIdx;
  const previewIsDefault = previewDialIdx < 0;
  const previewChoice = previewIsDefault
    ? defaultChoice
    : (DIAL_CHOICES[previewDialIdx] ?? defaultChoice);

  const previewLevel = previewIsDefault
    ? t("Default")
    : t(previewChoice.label);
  const activeTriggerLabel = isDefault
    ? t("Default")
    : t(DIAL_SHORT_LABEL[activeChoice.value] ?? activeChoice.label);
  const activeFullLevel = isDefault ? t("Default") : t(activeChoice.label);
  const title = t("Thinking effort · {level}", { level: activeFullLevel });

  const clearTimers = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const dismiss = useCallback(
    (restoreFocus = false) => {
      clearTimers();
      draggingRef.current = false;
      pinnedRef.current = false;
      setOpen(false);
      setDragging(false);
      setDragRad(null);
      setHoveredStop(null);
      if (restoreFocus) queueMicrotask(() => triggerRef.current?.focus());
    },
    [clearTimers],
  );

  useOutsideDismiss(open, rootRef, () => dismiss(false));
  useEffect(() => clearTimers, [clearTimers]);

  const selectDialStop = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(DIAL_STOPS - 1, nextIdx));
      const picked = DIAL_CHOICES[clamped];
      if (!picked) return;
      const nextEffort = picked.value || undefined;
      if (nextEffort !== value) onSelect(nextEffort);
    },
    [onSelect, value],
  );

  const handleMouseEnter = () => {
    clearTimers();
    if (open) return;
    openTimerRef.current = setTimeout(() => setOpen(true), 120);
  };

  const handleMouseLeave = () => {
    clearTimers();
    if (draggingRef.current || pinnedRef.current) return;
    closeTimerRef.current = setTimeout(() => {
      if (draggingRef.current || pinnedRef.current) return;
      setOpen(false);
      setHoveredStop(null);
    }, 220);
  };

  const pointerToDial = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * DIAL_VIEW_W;
    const y = ((clientY - rect.top) / rect.height) * DIAL_VIEW_H;
    const dx = x - DIAL_CX;
    const dy = DIAL_CY - y;
    let rad = Math.atan2(dy, dx);
    if (rad < 0) rad = dx < 0 ? Math.PI : 0;
    const progress = 1 - rad / Math.PI;
    const snappedIdx = Math.round(progress * (DIAL_STOPS - 1));
    return { rad, snappedIdx };
  }, []);

  const handleDialPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    clearTimers();
    const mapped = pointerToDial(event.clientX, event.clientY);
    if (!mapped) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    draggingRef.current = true;
    setDragging(true);
    setDragRad(mapped.rad);
    setHoveredStop(null);
    selectDialStop(mapped.snappedIdx);
  };

  const handleDialPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    clearTimers();
    const mapped = pointerToDial(event.clientX, event.clientY);
    if (!mapped) return;
    setDragRad(mapped.rad);
    selectDialStop(mapped.snappedIdx);
  };

  const handleDialPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    draggingRef.current = false;
    setDragging(false);
    setDragRad(null);
  };

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (!open) return;
    const delta =
      Math.abs(event.deltaY) >= Math.abs(event.deltaX)
        ? event.deltaY
        : event.deltaX;
    if (Math.abs(delta) < 4) return;
    event.preventDefault();
    const base = isDefault ? 2 : activeDialIdx;
    selectDialStop(base + (delta < 0 ? 1 : -1));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      dismiss(true);
      return;
    }
    if (!open) return;
    const base = isDefault ? 2 : activeDialIdx;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      selectDialStop(base + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      selectDialStop(base - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      selectDialStop(0);
    } else if (event.key === "End") {
      event.preventDefault();
      selectDialStop(DIAL_STOPS - 1);
    }
  };

  // Monotonic angle: 0% (180° unlit) for Off, 50% (90° apex ghost) for Auto, or live drag angle.
  const effectiveIdx = dragStep ?? (isDefault ? 2 : activeDialIdx);
  const displayRad =
    dragging && dragRad !== null ? dragRad : stopIndexToRad(effectiveIdx);
  const startPt = polarPoint(DIAL_CX, DIAL_CY, DIAL_R, Math.PI);
  const endPt = polarPoint(DIAL_CX, DIAL_CY, DIAL_R, 0);
  const knobPt = polarPoint(DIAL_CX, DIAL_CY, DIAL_R, displayRad);
  const trackPath = `M ${startPt.x} ${startPt.y} A ${DIAL_R} ${DIAL_R} 0 0 1 ${endPt.x} ${endPt.y}`;
  // Only light the colorful gradient arc when explicit intensity > Off (or while dragging right of Off).
  const showColorArc =
    dragging
      ? displayRad < Math.PI - 0.03
      : !isDefault && activeDialIdx > 0;
  const activeArcPath = `M ${startPt.x} ${startPt.y} A ${DIAL_R} ${DIAL_R} 0 0 1 ${knobPt.x.toFixed(2)} ${knobPt.y.toFixed(2)}`;
  const knobAccent =
    isDefault && !dragging
      ? "#64748b"
      : (STOP_ACCENT[effectiveIdx] ?? STOP_ACCENT[0]);
  const previewAccent = previewIsDefault
    ? undefined
    : previewDialIdx > 0
      ? STOP_ACCENT[previewDialIdx]
      : undefined;

  // 16 subtle watch-bezel degree ticks along the 180° inner rim (every 11.25°, major at every 45° stop!)
  const minorTicks = Array.from({ length: 17 }, (_, i) => {
    const rad = Math.PI * (1 - i / 16);
    const isMajor = i % 4 === 0;
    const inner = polarPoint(DIAL_CX, DIAL_CY, isMajor ? 54 : 57, rad);
    const outer = polarPoint(DIAL_CX, DIAL_CY, 60, rad);
    return {
      i,
      isMajor,
      inner,
      outer,
      passed: showColorArc && rad >= displayRad - 0.01,
    };
  });

  // Trigger tier key for symmetric Light & Dark CSS tinting
  const tierKey = isDefault ? "auto" : value;

  return (
    <div
      className={`${controlStyles.control} ${styles.effortControl}`}
      ref={rootRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          dismiss(false);
        }
      }}
    >
      <button
        type="button"
        ref={triggerRef}
        className={`${controlStyles.trigger} ${styles.effortTrigger}`}
        data-effort-tier={tierKey}
        data-effort-set={value ? "true" : undefined}
        aria-label={title}
        data-tip={open ? undefined : title}
        data-tip-side="top"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          clearTimers();
          if (open && pinnedRef.current) {
            dismiss(false);
          } else {
            pinnedRef.current = true;
            setOpen(true);
          }
        }}
      >
        <EffortDial step={Math.max(0, activeDialIdx)} isDefault={isDefault} />
        <span className={styles.effortTriggerBadge}>{activeTriggerLabel}</span>
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label={t("Thinking effort")}
          data-composer-popover="true"
          data-dial-dragging={dragging ? "true" : undefined}
          className={styles.effortDialPopover}
          onWheel={handleWheel}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${DIAL_VIEW_W} ${DIAL_VIEW_H}`}
            className={styles.effortDialSvg}
            role="slider"
            tabIndex={0}
            aria-label={t("Thinking effort")}
            aria-valuemin={0}
            aria-valuemax={DIAL_STOPS - 1}
            aria-valuenow={Math.max(0, activeDialIdx)}
            aria-valuetext={`${activeFullLevel} · ${t(activeChoice.hint)}`}
            onPointerDown={handleDialPointerDown}
            onPointerMove={handleDialPointerMove}
            onPointerUp={handleDialPointerUp}
            onPointerCancel={handleDialPointerUp}
          >
            <defs>
              <linearGradient
                id={gradId}
                x1="0%"
                y1="100%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="50%" stopColor="#6366f1" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>

            {/* Subtle watch-bezel degree ticks aligned to every 45° stop */}
            <g aria-hidden="true">
              {minorTicks.map((tick) => (
                <line
                  key={tick.i}
                  x1={tick.inner.x.toFixed(1)}
                  y1={tick.inner.y.toFixed(1)}
                  x2={tick.outer.x.toFixed(1)}
                  y2={tick.outer.y.toFixed(1)}
                  className={
                    tick.passed
                      ? styles.dialTickActive
                      : tick.isMajor
                        ? styles.dialTickMajor
                        : styles.dialTick
                  }
                />
              ))}
            </g>

            {/* Recessed semicircle track */}
            <path d={trackPath} pointerEvents="none" className={styles.dialTrack} />

            {/* Luminous active arc sweeping cleanly from 0% (Off) to current stop */}
            {showColorArc ? (
              <path
                d={activeArcPath}
                stroke={`url(#${gradId})`}
                pointerEvents="none"
                className={
                  dragging ? styles.dialFillDragging : styles.dialFill
                }
              />
            ) : null}

            {/* 5 uniform monotonic stop dots + evenly spaced outer labels */}
            {DIAL_CHOICES.map((item, stopIdx) => {
              const rad = stopIndexToRad(stopIdx);
              const dot = polarPoint(DIAL_CX, DIAL_CY, DIAL_R, rad);
              const lbl = polarPoint(DIAL_CX, DIAL_CY, DIAL_LABEL_R, rad);
              const isSelected = !isDefault && stopIdx === activeDialIdx;
              const isHovered = hoveredStop === stopIdx && !dragging;
              const isPassed = showColorArc && stopIdx <= effectiveIdx;
              const rimLabel = t(DIAL_SHORT_LABEL[item.value] ?? item.label);
              return (
                <g
                  key={item.value}
                  className={styles.dialStopGroup}
                  onPointerEnter={() => setHoveredStop(stopIdx)}
                  onPointerLeave={() =>
                    setHoveredStop((cur) => (cur === stopIdx ? null : cur))
                  }
                >
                  <circle cx={dot.x} cy={dot.y} r={15} fill="transparent" />
                  {isHovered && !isSelected ? (
                    <circle
                      cx={dot.x}
                      cy={dot.y}
                      r={6.5}
                      fill={STOP_ACCENT[stopIdx]}
                      opacity={0.22}
                      pointerEvents="none"
                    />
                  ) : null}
                  {/* Uniform precision stop dot geometry across all 5 stops */}
                  <circle
                    cx={dot.x}
                    cy={dot.y}
                    r={isPassed ? 2.4 : 2.2}
                    pointerEvents="none"
                    className={
                      isPassed ? styles.dialDotPassed : styles.dialDot
                    }
                  />
                  <text
                    x={lbl.x}
                    y={lbl.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className={
                      isSelected
                        ? styles.dialStopLabelActive
                        : styles.dialStopLabel
                    }
                  >
                    {rimLabel}
                  </text>
                </g>
              );
            })}

            {/* Interactive glowing dial knob (clean, zero inward pointer stub collision) */}
            <g className={styles.dialKnobGroup}>
              <circle
                cx={knobPt.x}
                cy={knobPt.y}
                r={dragging ? 12.5 : 10.5}
                fill={knobAccent}
                className={
                  isDefault && !dragging
                    ? styles.dialKnobHaloMuted
                    : styles.dialKnobHalo
                }
              />
              <circle
                cx={knobPt.x}
                cy={knobPt.y}
                r={dragging ? 8.2 : 7.2}
                stroke={knobAccent}
                className={
                  isDefault && !dragging
                    ? styles.dialKnobAuto
                    : styles.dialKnob
                }
              />
            </g>

            {/* Unobstructed center readout raised cleanly into dome belly */}
            <text
              x={DIAL_CX}
              y={DIAL_CY - 30}
              textAnchor="middle"
              dominantBaseline="central"
              fill={previewAccent}
              className={styles.dialCenterValue}
            >
              {previewLevel}
            </text>
            <text
              x={DIAL_CX}
              y={DIAL_CY - 11}
              textAnchor="middle"
              dominantBaseline="central"
              className={styles.dialCenterHint}
            >
              {t(previewChoice.hint)}
            </text>
          </svg>

          {/* Clean Auto / Profile Default reset pill centered in the dome base */}
          <div className={styles.dialBaseRow}>
            <button
              type="button"
              aria-pressed={isDefault}
              className={styles.dialAutoPill}
              onClick={() => onSelect(undefined)}
            >
              {isDefault ? t("Auto (Default)") : t("Reset to auto")}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ModelChip({
  onManage,
  runtimeLabel,
  pendingLabel,
  control,
  facts,
}: {
  onManage?: (() => void) | undefined;
  /** Explicit session override. Otherwise the chip follows the profile. */
  runtimeLabel: string | null;
  /** A saved Profile default the server has not started using yet. */
  pendingLabel?: string | null | undefined;
  control: ModelControlProps;
  /** What the server can prove about the model the chip names. */
  facts?: readonly string[] | undefined;
}) {
  const t = useUiText();
  const popover = usePopover();
  const menuId = useId();
  const selectedName = control.groups
    .find((group) => group.id === control.selected?.providerId)
    ?.models.find((model) => model.id === control.selected?.modelId)?.name;
  const label =
    runtimeLabel ??
    selectedName ??
    (control.state.status === "loading"
      ? control.labels.loading
      : control.labels.select);
  return (
    <div
      ref={popover.rootRef}
      className={controlStyles.control}
      onKeyDown={popover.onKeyDown}
    >
      <button
        ref={popover.triggerRef}
        type="button"
        className={`${controlStyles.trigger} ${styles.modelTrigger}`}
        aria-label={
          pendingLabel
            ? t("Model: {model}. {pending} after the server restarts", {
                model: label,
                pending: pendingLabel,
              })
            : t("Model: {model}", { model: label })
        }
        data-tip={facts?.length ? [label, ...facts].join(" · ") : label}
        data-tip-side="top"
        aria-haspopup="menu"
        aria-expanded={popover.open}
        aria-controls={popover.open ? menuId : undefined}
        disabled={control.locked || control.state.status === "unavailable"}
        onClick={() => popover.setOpen((value) => !value)}
      >
        <span className={controlStyles.triggerLabel}>{label}</span>
        {pendingLabel ? (
          <span className={controlStyles.pendingDot} aria-hidden="true" />
        ) : null}
        <Chevron open={popover.open} />
      </button>
      {popover.open ? (
        <ModelMenu
          menuId={menuId}
          className={styles.leftMenu}
          note={
            control.groups.length
              ? t(
                  "Changes the profile default from the next turn. Sessions with a model override keep it.",
                )
              : undefined
          }
          footer={
            onManage ? (
              <button
                type="button"
                role="menuitem"
                className={`${controlStyles.option} ${styles.menuFooter}`}
                onClick={() => {
                  popover.close(false);
                  onManage();
                }}
              >
                {t("Manage models…")}
              </button>
            ) : null
          }
          state={control.state}
          groups={control.groups}
          selected={control.selected}
          locked={control.locked}
          labels={control.labels}
          onChoose={(providerId, model) => {
            popover.close(true);
            if (
              control.selected?.providerId === providerId &&
              control.selected.modelId === model.id
            )
              return;
            control.onSelect({ providerId, modelId: model.id });
          }}
          {...(control.onRetry ? { onRetry: control.onRetry } : {})}
        />
      ) : null}
    </div>
  );
}

/** Keep the selected skills visible and editable in the draft. */
function SkillsMenuItems({
  list,
  isSelected,
  onUse,
  showWorkflows,
  onManage,
}: {
  list: SkillsLoad;
  isSelected: (name: string) => boolean;
  onUse: (name: string) => void;
  showWorkflows: boolean;
  onManage: (mode: "workflows" | "skills") => void;
}) {
  const t = useUiText();
  return (
    <>
      {showWorkflows && (
        <button
          type="button"
          role="menuitem"
          className={controlStyles.option}
          onClick={() => onManage("workflows")}
        >
          {t("Skill workflows")}
        </button>
      )}
      <p className={controlStyles.status}>
        {t(
          "Select a skill to add its instruction to the draft. Select it again to remove it.",
        )}
      </p>
      {list.status === "loading" ? (
        <p className={controlStyles.status}>{t("Loading skills…")}</p>
      ) : null}
      {list.status === "error" ? (
        <p className={controlStyles.status} role="alert">
          {t("Couldn't load this Profile's skills.")}
        </p>
      ) : null}
      {list.status === "ready" && list.skills.length === 0 ? (
        <p className={controlStyles.status}>
          {t("No skills are installed in this Profile.")}
        </p>
      ) : null}
      {list.status === "ready"
        ? list.skills.map((skill) => (
            <button
              key={skill.name}
              type="button"
              role="menuitemcheckbox"
              aria-checked={isSelected(skill.name)}
              className={controlStyles.option}
              onClick={() => onUse(skill.name)}
            >
              <span className={controlStyles.optionCopy}>
                <span className={controlStyles.optionName}>
                  {isSelected(skill.name) && "✓ "}
                  {skill.name}
                </span>
                <span className={controlStyles.optionDescription}>
                  {[
                    skill.version ? `v${skill.version}` : null,
                    skill.toolCount > 0
                      ? t("{count} tool(s)", { count: skill.toolCount })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </button>
          ))
        : null}
      <button
        type="button"
        role="menuitem"
        className={`${controlStyles.option} ${styles.menuFooter}`}
        onClick={() => onManage("skills")}
      >
        {t("Manage skills…")}
      </button>
    </>
  );
}

const attachmentLimits = "Files up to 50 MiB · Images up to 20 MiB";

/** The "+" menu's skill-actions section; hooks stay unconditional here. */
function AddMenuSkillActions({
  props,
  listening,
  headingId,
}: {
  props: SkillActionsStateProps;
  listening: boolean;
  headingId: string;
}) {
  const t = useUiText();
  const state = useSkillActionsState({ ...props, listening });
  // A server without the surface gets no section at all (T-0422).
  if (!state.actionsAvailable) return null;
  return (
    <div role="group" aria-labelledby={headingId} className={styles.addSection}>
      <p id={headingId} className={styles.addHeading}>
        {t("Skill actions")}
      </p>
      <SkillActionsContent state={state} />
    </div>
  );
}

/** Files, the working folder and optional tools share the same menu on every screen. */
export function ComposerAddMenu({
  folder,
  onConnectors,
  skills,
  skillActions,
  onAttachFiles,
}: {
  skills: {
    load: () => Promise<InstalledSkill[]>;
    isSelected: (name: string) => boolean;
    onUse: (name: string) => void;
    showWorkflows: boolean;
    onManage: (mode: "workflows" | "skills") => void;
  } | null;
  folder?: {
    name: string;
    path: string;
    disabled: boolean;
    onChoose: () => void;
  } | null;
  onConnectors: (() => void) | null;
  skillActions: SkillActionsStateProps | null;
  onAttachFiles: ((kind?: "files" | "photos") => void) | null;
}) {
  const t = useUiText();
  const popover = usePopover();
  const menuId = useId();
  const limitsId = useId();
  const skillsHeadingId = useId();
  const [skillsOpen, setSkillsOpen] = useState(false);
  const skillsRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const showMain = () => {
    setSkillsOpen(false);
    requestAnimationFrame(() => skillsRef.current?.focus());
  };
  const actionsHeadingId = useId();
  const list = useSkillsList(
    popover.open && skillsOpen && skills !== null,
    () => (skills ? skills.load() : Promise.resolve([])),
  );
  return (
    <div
      ref={popover.rootRef}
      className={controlStyles.control}
      onKeyDown={(event) => {
        if (event.key === "Escape" && popover.open && skillsOpen) {
          event.preventDefault();
          event.stopPropagation();
          showMain();
        } else popover.onKeyDown(event);
      }}
    >
      <button
        ref={popover.triggerRef}
        type="button"
        className={`${controlStyles.trigger} ${styles.iconTrigger}`}
        aria-label={t("Add skills or files")}
        data-tip={t("Add skills or files")}
        data-tip-side="top"
        aria-haspopup="menu"
        aria-expanded={popover.open}
        aria-controls={popover.open ? menuId : undefined}
        onClick={() => {
          setSkillsOpen(false);
          popover.setOpen((value) => !value);
        }}
      >
        <PlusIcon size={19} />
      </button>
      {popover.open ? (
        <div
          id={menuId}
          className={`${controlStyles.menu} ${styles.leftMenu} ${styles.addMenu}`}
          role="menu"
          aria-label={t("Add")}
          aria-busy={list.status === "loading"}
        >
          {skillsOpen && skills ? (
            <div
              role="group"
              aria-labelledby={skillsHeadingId}
              className={styles.addSection}
            >
              <button
                id={skillsHeadingId}
                type="button"
                role="menuitem"
                ref={backRef}
                className={`${controlStyles.option} ${styles.addOption}`}
                onClick={showMain}
              >
                <ArrowLeftIcon size={16} />
                {t("Skills")}
              </button>
              <SkillsMenuItems
                list={list}
                isSelected={skills.isSelected}
                onUse={(name) => {
                  popover.close(false);
                  skills.onUse(name);
                }}
                showWorkflows={skills.showWorkflows}
                onManage={(mode) => {
                  popover.close(false);
                  skills.onManage(mode);
                }}
              />
            </div>
          ) : (
            <>
              {onAttachFiles ? (
                <>
                  <small id={limitsId} className={styles.fileLimits}>
                    {t(attachmentLimits)}
                  </small>
                  <button
                    type="button"
                    role="menuitem"
                    className={`${controlStyles.option} ${styles.addOption}`}
                    onClick={() => {
                      popover.close(false);
                      onAttachFiles();
                    }}
                    aria-describedby={limitsId}
                  >
                    <PaperclipIcon />
                    <span>{t("Attach files")}</span>
                  </button>
                </>
              ) : null}
              {onAttachFiles ? (
                <button
                  type="button"
                  role="menuitem"
                  className={`${controlStyles.option} ${styles.addOption}`}
                  onClick={() => {
                    popover.close(false);
                    onAttachFiles("photos");
                  }}
                >
                  <FileIcon size={16} /> {t("Choose photos")}
                </button>
              ) : null}
              {folder && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={folder.disabled}
                  title={folder.path}
                  aria-label={t(
                    "Folder {path}. Start a new session in another folder",
                    { path: folder.path },
                  )}
                  className={`${controlStyles.option} ${styles.addOption}`}
                  onClick={() => {
                    popover.close(false);
                    folder.onChoose();
                  }}
                >
                  <FolderIcon size={16} />
                  <span className={controlStyles.triggerLabel}>
                    {t("Change folder")} · {folder.name}
                  </span>
                </button>
              )}
              {skills && (
                <button
                  ref={skillsRef}
                  type="button"
                  role="menuitem"
                  className={`${controlStyles.option} ${styles.addOption}`}
                  onClick={() => {
                    setSkillsOpen(true);
                    requestAnimationFrame(() => backRef.current?.focus());
                  }}
                >
                  <StarIcon size={16} />
                  <span>{t("Skills")}</span>
                  <ChevronDownIcon className={styles.submenuIcon} />
                </button>
              )}
              {onConnectors && (
                <button
                  type="button"
                  role="menuitem"
                  className={`${controlStyles.option} ${styles.addOption}`}
                  onClick={() => {
                    popover.close(false);
                    onConnectors();
                  }}
                >
                  <LinkIcon size={16} />
                  {t("Connectors")}
                </button>
              )}
              {skillActions ? (
                <AddMenuSkillActions
                  props={skillActions}
                  listening={popover.open}
                  headingId={actionsHeadingId}
                />
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** One control for the current draft estimate and the session's reported usage. */
export function UsageChip({
  usage,
  contextPercent,
  estimate,
}: {
  usage: SessionUsage | null | undefined;
  estimate: DraftEstimate | null;
  contextPercent: number | null;
}) {
  const t = useUiText();
  const { language } = usePreferences();
  const locale = language === "zh" ? "zh-CN" : "en-US";
  const popover = usePopover();
  const panelId = useId();
  const summary = usage
    ? [
        t("{count} tokens", {
          count: formatTokenCount(
            usage.inputTokens + usage.outputTokens,
            locale,
          ),
        }),
        usage.plan
          ? t("Included in plan")
          : usage.costUsd
            ? `≈${formatUsd(usage.costUsd)}`
            : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const count = estimate ? formatTokenCount(estimate.draftTokens, locale) : "";
  const label = estimate ? t("This message ≈{count} tokens", { count }) : "";
  const nearlyFull = estimate?.reachesThreshold;
  const description = [
    label &&
      (nearlyFull
        ? t("{label}, estimated. The server will compact first.", { label })
        : t("{label}, estimated", { label })),
    summary && t("This session used {summary}", { summary }),
  ]
    .filter(Boolean)
    .join(" · ");
  const exact = (value: number) => new Intl.NumberFormat(locale).format(value);
  return (
    <div
      ref={popover.rootRef}
      className={controlStyles.control}
      onKeyDown={popover.onKeyDown}
      data-draft-estimate={estimate ? true : undefined}
    >
      <button
        ref={popover.triggerRef}
        type="button"
        className={`${controlStyles.trigger} ${styles.usage}`}
        data-tone={nearlyFull ? "attention" : undefined}
        aria-label={description}
        title={description}
        aria-expanded={popover.open}
        aria-controls={popover.open ? panelId : undefined}
        onClick={() => popover.setOpen((value) => !value)}
      >
        <span className={styles.usageLabel}>{label || summary}</span>
        <span className={styles.usageCompact} aria-hidden="true">
          <UsageIcon size={16} />
          {count && <span>≈{count}</span>}
        </span>
      </button>
      {popover.open ? (
        <div
          id={panelId}
          className={`${controlStyles.menu} ${styles.rightMenu} ${styles.usagePanel}`}
          role="group"
          aria-label={estimate ? t("Before sending") : t("Session usage")}
          tabIndex={0}
        >
          {estimate && (
            <section>
              <strong>{t("Before sending")}</strong>
              <dl>
                <div>
                  <dt>{t("This message")}</dt>
                  <dd>≈{exact(estimate.draftTokens)}</dd>
                </div>
                <div>
                  <dt>{t("Context so far")}</dt>
                  <dd>
                    {estimate.contextTokens !== null
                      ? `≈${exact(estimate.contextTokens)}`
                      : t("Not reported")}
                  </dd>
                </div>
                {estimate.afterPercent !== null && estimate.window !== null ? (
                  <div>
                    <dt>{t("After sending")}</dt>
                    <dd>
                      {t("≈{percent}% of {window}", {
                        percent: estimate.afterPercent,
                        window: exact(estimate.window),
                      })}
                    </dd>
                  </div>
                ) : null}
                {estimate.attachments > 0 ? (
                  <div>
                    <dt>{t("Attachments")}</dt>
                    <dd>{t("Not counted")}</dd>
                  </div>
                ) : null}
              </dl>
              {nearlyFull && estimate.threshold !== null ? (
                <p className={styles.estimateWarning}>
                  {t(
                    "With this message the context reaches the server’s compaction threshold of about {threshold}, so it will compact older messages first.",
                    { threshold: exact(estimate.threshold) },
                  )}
                </p>
              ) : null}
              <p>
                {[
                  t(
                    "Estimated from the character count, the same way the server estimates its context. The model’s own count will differ.",
                  ),
                  estimate.contextSource === "prompt"
                    ? t(
                        "The context is the server’s most recently reported estimate, instructions and tool definitions included; it updates when the change passes a threshold, so it can lag.",
                      )
                    : estimate.contextSource === "transcript"
                      ? t(
                          "The context is the server’s estimate of the conversation so far; instructions and tool definitions sent with every request are not in it.",
                        )
                      : t(
                          "This server has not reported the context for this session.",
                        ),
                  estimate.window === null
                    ? t(
                        "The context window is known once this session replies while this page is open.",
                      )
                    : null,
                  t(
                    "Not included: the reply, and this turn’s tool calls and their output.",
                  ),
                  estimate.attachments > 0
                    ? t(
                        "{count} attachments are not counted; their size is only known once sent.",
                        { count: estimate.attachments },
                      )
                    : null,
                  t(
                    "Usage and the server’s estimated cost for this turn appear after the reply.",
                  ),
                ]
                  .filter(Boolean)
                  // Chinese sentences run on without a space after 。
                  .join(language === "zh" ? "" : " ")}
              </p>
            </section>
          )}
          {usage && (
            <section>
              <strong>{t("Session usage")}</strong>
              <dl>
                <div>
                  <dt>{t("Input tokens")}</dt>
                  <dd>{exact(usage.inputTokens)}</dd>
                </div>
                <div>
                  <dt>{t("Output tokens")}</dt>
                  <dd>{exact(usage.outputTokens)}</dd>
                </div>
                {usage.cachedTokens > 0 ? (
                  <div>
                    <dt>{t("Cached input tokens")}</dt>
                    <dd>{exact(usage.cachedTokens)}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>{t("Estimated cost")}</dt>
                  <dd>
                    {usage.plan
                      ? t("Included in plan")
                      : usage.costUsd !== undefined
                        ? formatUsd(usage.costUsd)
                        : t("Not reported")}
                  </dd>
                </div>
                {contextPercent !== null ? (
                  <div>
                    <dt>{t("Context window used")}</dt>
                    <dd>{contextPercent}%</dd>
                  </div>
                ) : null}
              </dl>
              <p>
                {t(
                  "Totals for this session as reported by the server. Cost is the server’s estimate from its price table, not a bill.",
                )}
              </p>
            </section>
          )}
        </div>
      ) : null}
    </div>
  );
}

function PaperclipIcon() {
  return (
    <svg {...svgProps(14, "0 0 16 16", undefined)}>
      <path d="m13.25 7.5-5.4 5.4a3.18 3.18 0 0 1-4.5-4.5l5.6-5.6a2.12 2.12 0 0 1 3 3L6.4 11.35a1.06 1.06 0 0 1-1.5-1.5L10 4.75" />
    </svg>
  );
}
