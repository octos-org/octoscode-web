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

export interface RotaryDialStop {
  readonly id: string;
  /** Short rim label rendered around the 180° semicircle (e.g. "关闭", "高", "联网"). */
  readonly rimLabel: string;
  /** Primary center readout label (e.g. "最高", "允许联网"). */
  readonly title: string;
  /** Concise 1-line description below center readout. */
  readonly hint: string;
  /** Accent hex color for this stop's knob ring, halo, and center title. */
  readonly accent: string;
  /** When false (e.g. 0% Off / Read-only), keep the arc track unlit. */
  readonly lit?: boolean;
}

export interface RotaryArcDialProps {
  readonly ariaLabel: string;
  readonly stops: readonly RotaryDialStop[];
  /** Active stop index (`0..stops.length - 1`), or `-1` when in Auto/Default mode. */
  readonly activeIndex: number;
  /** When `activeIndex < 0` (Auto), display these center strings and place the ghost knob at apex. */
  readonly autoCopy?: { readonly title: string; readonly hint: string } | undefined;
  /** 3-stop SVG linearGradient colors from 180° (left) to 0° (right). */
  readonly gradient: readonly [string, string, string];
  readonly disabled?: boolean | undefined;
  /** True while an async change is confirming; preserves open dial and crisp trigger opacity. */
  readonly busy?: boolean | undefined;
  /**
   * When true (recommended for async server settings), dragging smoothly previews
   * stops at 60fps and calls `onSelectIndex` once on pointer release.
   */
  readonly commitOnRelease?: boolean | undefined;
  /** Trigger button contents (icon + fixed-width short label). */
  readonly triggerContent: ReactNode;
  readonly triggerClassName?: string | undefined;
  readonly triggerAriaLabel: string;
  readonly triggerDataTip?: string | undefined;
  readonly triggerDataAttrs?: Record<string, string | undefined> | undefined;
  /**
   * Optional direct click behavior on the trigger button (e.g. 1-click toggle Web ON/OFF).
   * When omitted, clicking the trigger toggles/pins the semicircular dial open.
   */
  readonly onTriggerClick?: (() => void) | undefined;
  readonly onSelectIndex: (index: number) => void;
  /** Optional compact footer inside the dome base (e.g. "恢复自动" pill or retry action). */
  readonly baseFooter?: ReactNode | undefined;
}

import styles from "./RotaryArcDial.module.css";

const DIAL_CX = 134;
const DIAL_CY = 114;
const DIAL_R = 70;
const DIAL_LABEL_R = 100;
const DIAL_VIEW_W = 268;
const DIAL_VIEW_H = 132;

function stopIndexToRad(step: number, count: number): number {
  if (count <= 1) return Math.PI / 2;
  const clamped = Math.max(0, Math.min(count - 1, step));
  return Math.PI * (1 - clamped / (count - 1));
}

function polarPoint(cx: number, cy: number, r: number, rad: number) {
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

/**
 * Shared hover-blooming 180° semicircular rotary dial widget used by Composer
 * controls (Thinking effort & Web/Access mode).
 * Supports hover bloom, click on any stop, continuous polar-angle drag dialing,
 * mouse-wheel stepping, and keyboard slider navigation.
 */
export function RotaryArcDial({
  ariaLabel,
  stops,
  activeIndex,
  autoCopy,
  gradient,
  disabled = false,
  busy = false,
  commitOnRelease = false,
  triggerContent,
  triggerClassName = "",
  triggerAriaLabel,
  triggerDataTip,
  triggerDataAttrs,
  onTriggerClick,
  onSelectIndex,
  baseFooter,
}: RotaryArcDialProps) {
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

  const count = stops.length;
  const isAuto = activeIndex < 0;
  const clampedActive = isAuto
    ? -1
    : Math.max(0, Math.min(count - 1, activeIndex));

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

  // Outside pointerdown dismiss (safe because all conditional SVG visuals use pointerEvents="none")
  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        dismiss(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [open, dismiss]);

  useEffect(() => {
    if (disabled && open) dismiss(false);
  }, [disabled, open, dismiss]);

  useEffect(() => clearTimers, [clearTimers]);

  const selectStop = useCallback(
    (nextIdx: number) => {
      if (disabled || count === 0) return;
      const clamped = Math.max(0, Math.min(count - 1, nextIdx));
      if (clamped !== clampedActive) onSelectIndex(clamped);
    },
    [disabled, count, clampedActive, onSelectIndex],
  );

  const handleMouseEnter = () => {
    if (disabled || count === 0) return;
    clearTimers();
    if (open) return;
    openTimerRef.current = setTimeout(() => setOpen(true), 110);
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

  const pointerToDial = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg || count === 0) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const x = ((clientX - rect.left) / rect.width) * DIAL_VIEW_W;
      const y = ((clientY - rect.top) / rect.height) * DIAL_VIEW_H;
      const dx = x - DIAL_CX;
      const dy = DIAL_CY - y;
      let rad = Math.atan2(dy, dx);
      if (rad < 0) rad = dx < 0 ? Math.PI : 0;
      const progress = 1 - rad / Math.PI;
      const snappedIdx =
        count <= 1 ? 0 : Math.round(progress * (count - 1));
      return { rad, snappedIdx };
    },
    [count],
  );

  const handleDialPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || disabled) return;
    event.preventDefault();
    clearTimers();
    const mapped = pointerToDial(event.clientX, event.clientY);
    if (!mapped) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    draggingRef.current = true;
    setDragging(true);
    setDragRad(mapped.rad);
    setHoveredStop(null);
    if (!commitOnRelease) selectStop(mapped.snappedIdx);
  };

  const handleDialPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    clearTimers();
    const mapped = pointerToDial(event.clientX, event.clientY);
    if (!mapped) return;
    setDragRad(mapped.rad);
    if (!commitOnRelease) selectStop(mapped.snappedIdx);
  };

  const handleDialPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const mapped = commitOnRelease
      ? pointerToDial(event.clientX, event.clientY)
      : null;
    draggingRef.current = false;
    setDragging(false);
    setDragRad(null);
    if (commitOnRelease && mapped) selectStop(mapped.snappedIdx);
  };

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (!open || disabled || count === 0) return;
    const delta =
      Math.abs(event.deltaY) >= Math.abs(event.deltaX)
        ? event.deltaY
        : event.deltaX;
    if (Math.abs(delta) < 4) return;
    event.preventDefault();
    const base = isAuto ? Math.floor((count - 1) / 2) : clampedActive;
    selectStop(base + (delta < 0 ? 1 : -1));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      dismiss(true);
      return;
    }
    if (!open || disabled || count === 0) return;
    const base = isAuto ? Math.floor((count - 1) / 2) : clampedActive;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      selectStop(base + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      selectStop(base - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      selectStop(0);
    } else if (event.key === "End") {
      event.preventDefault();
      selectStop(count - 1);
    }
  };

  const dragStep =
    dragging && dragRad !== null && count > 1
      ? Math.round((1 - dragRad / Math.PI) * (count - 1))
      : null;
  const previewIdx =
    dragStep !== null
      ? dragStep
      : hoveredStop !== null
        ? hoveredStop
        : clampedActive;
  const previewStop = previewIdx >= 0 ? stops[previewIdx] : undefined;
  const activeStop = clampedActive >= 0 ? stops[clampedActive] : undefined;

  const apexIdx = Math.floor((count - 1) / 2);
  const effectiveIdx = dragStep ?? (isAuto ? apexIdx : clampedActive);
  const displayRad =
    dragging && dragRad !== null
      ? dragRad
      : stopIndexToRad(effectiveIdx, count);
  const startPt = polarPoint(DIAL_CX, DIAL_CY, DIAL_R, Math.PI);
  const endPt = polarPoint(DIAL_CX, DIAL_CY, DIAL_R, 0);
  const knobPt = polarPoint(DIAL_CX, DIAL_CY, DIAL_R, displayRad);
  const trackPath = `M ${startPt.x} ${startPt.y} A ${DIAL_R} ${DIAL_R} 0 0 1 ${endPt.x} ${endPt.y}`;

  const effectiveStop = stops[effectiveIdx];
  const showColorArc = dragging
    ? displayRad < Math.PI - 0.03
    : !isAuto && effectiveIdx > 0 && effectiveStop?.lit !== false;
  const activeArcPath = `M ${startPt.x} ${startPt.y} A ${DIAL_R} ${DIAL_R} 0 0 1 ${knobPt.x.toFixed(2)} ${knobPt.y.toFixed(2)}`;
  const knobAccent =
    isAuto && !dragging
      ? "#64748b"
      : (effectiveStop?.accent ?? "#64748b");
  const previewTitle = previewStop
    ? previewStop.title
    : (autoCopy?.title ?? "");
  const previewHint = previewStop ? previewStop.hint : (autoCopy?.hint ?? "");
  const previewAccent =
    previewStop && previewStop.lit !== false ? previewStop.accent : undefined;

  // 16 subtle watch-bezel degree ticks along the 180° inner rim (pulled inward 2px for clean knob halo clearance)
  const majorDivisor = count === 3 ? 8 : 4;
  const minorTicks = Array.from({ length: 17 }, (_, i) => {
    const rad = Math.PI * (1 - i / 16);
    const isMajor = i % majorDivisor === 0;
    const inner = polarPoint(DIAL_CX, DIAL_CY, isMajor ? 52 : 55, rad);
    const outer = polarPoint(DIAL_CX, DIAL_CY, 58, rad);
    const underKnob = Math.abs(rad - displayRad) < 0.095;
    return {
      i,
      isMajor,
      inner,
      outer,
      underKnob,
      passed: showColorArc && rad >= displayRad - 0.01,
    };
  });

  const valueText = activeStop
    ? `${activeStop.title} · ${activeStop.hint}`
    : autoCopy
      ? `${autoCopy.title} · ${autoCopy.hint}`
      : ariaLabel;

  return (
    <div
      className={styles.control}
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
        className={`${styles.trigger} ${triggerClassName}`}
        aria-label={triggerAriaLabel}
        data-tip={open ? undefined : triggerDataTip}
        data-tip-side="top"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-busy={busy || undefined}
        disabled={disabled}
        {...triggerDataAttrs}
        onClick={() => {
          clearTimers();
          if (onTriggerClick) {
            onTriggerClick();
            return;
          }
          if (open && pinnedRef.current) {
            dismiss(false);
          } else {
            pinnedRef.current = true;
            setOpen(true);
          }
        }}
      >
        {triggerContent}
      </button>

      {open && count > 0 ? (
        <div
          id={panelId}
          role="dialog"
          aria-label={ariaLabel}
          data-composer-popover="true"
          data-dial-dragging={dragging ? "true" : undefined}
          className={`${styles.popover} ${baseFooter ? styles.popoverWithBase : ""}`}
          onMouseEnter={clearTimers}
          onWheel={handleWheel}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${DIAL_VIEW_W} ${DIAL_VIEW_H}`}
            className={styles.svg}
            role="slider"
            tabIndex={0}
            aria-label={ariaLabel}
            aria-valuemin={0}
            aria-valuemax={Math.max(0, count - 1)}
            aria-valuenow={Math.max(0, clampedActive)}
            aria-valuetext={valueText}
            onPointerDown={handleDialPointerDown}
            onPointerMove={handleDialPointerMove}
            onPointerUp={handleDialPointerUp}
            onPointerCancel={handleDialPointerUp}
          >
            <defs>
              <linearGradient
                id={gradId}
                gradientUnits="userSpaceOnUse"
                x1={DIAL_CX - DIAL_R}
                y1={DIAL_CY}
                x2={DIAL_CX + DIAL_R}
                y2={DIAL_CY}
              >
                <stop offset="0%" stopColor={gradient[0]} />
                <stop offset="50%" stopColor={gradient[1]} />
                <stop offset="100%" stopColor={gradient[2]} />
              </linearGradient>
            </defs>

            {/* Watch-bezel degree ticks (chromatically matched to the horizontal arc gradient) */}
            <g aria-hidden="true" pointerEvents="none">
              {minorTicks.map((tick) =>
                tick.underKnob ? null : (
                  <line
                    key={tick.i}
                    x1={tick.inner.x.toFixed(1)}
                    y1={tick.inner.y.toFixed(1)}
                    x2={tick.outer.x.toFixed(1)}
                    y2={tick.outer.y.toFixed(1)}
                    stroke={tick.passed ? `url(#${gradId})` : undefined}
                    className={
                      tick.passed
                        ? styles.tickActive
                        : tick.isMajor
                          ? styles.tickMajor
                          : styles.tick
                    }
                  />
                ),
              )}
            </g>

            {/* Recessed semicircle track */}
            <path d={trackPath} pointerEvents="none" className={styles.track} />

            {/* Active luminous arc */}
            {showColorArc ? (
              <path
                d={activeArcPath}
                stroke={`url(#${gradId})`}
                pointerEvents="none"
                className={styles.fill}
              />
            ) : null}

            {/* Uniform milled stop dots + outer rim labels */}
            {stops.map((stop, stopIdx) => {
              const rad = stopIndexToRad(stopIdx, count);
              const dot = polarPoint(DIAL_CX, DIAL_CY, DIAL_R, rad);
              const lbl = polarPoint(DIAL_CX, DIAL_CY, DIAL_LABEL_R, rad);
              const isSelected = !isAuto && stopIdx === clampedActive;
              const isHovered = hoveredStop === stopIdx && !dragging;
              const isPassed = showColorArc && stopIdx <= effectiveIdx;
              return (
                <g
                  key={stop.id}
                  className={styles.stopGroup}
                  onPointerEnter={() => setHoveredStop(stopIdx)}
                  onPointerLeave={() =>
                    setHoveredStop((cur) => (cur === stopIdx ? null : cur))
                  }
                >
                  <circle cx={dot.x} cy={dot.y} r={16} fill="transparent" />
                  {isHovered && !isSelected ? (
                    <circle
                      cx={dot.x}
                      cy={dot.y}
                      r={6.5}
                      fill={stop.accent}
                      opacity={0.22}
                      pointerEvents="none"
                    />
                  ) : null}
                  <circle
                    cx={dot.x}
                    cy={dot.y}
                    r={isPassed ? 2.4 : 2.2}
                    pointerEvents="none"
                    className={isPassed ? styles.dotPassed : styles.dot}
                  />
                  <text
                    x={lbl.x}
                    y={lbl.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className={
                      isSelected ? styles.stopLabelActive : styles.stopLabel
                    }
                  >
                    {stop.rimLabel}
                  </text>
                </g>
              );
            })}

            {/* Glowing dial knob */}
            <g className={styles.knobGroup} pointerEvents="none">
              <circle
                cx={knobPt.x}
                cy={knobPt.y}
                r={dragging ? 12.5 : 10.5}
                fill={knobAccent}
                className={
                  isAuto && !dragging ? styles.knobHaloMuted : styles.knobHalo
                }
              />
              <circle
                cx={knobPt.x}
                cy={knobPt.y}
                r={dragging ? 8.2 : 7.2}
                stroke={knobAccent}
                className={isAuto && !dragging ? styles.knobAuto : styles.knob}
              />
            </g>

            {/* Unobstructed center readout */}
            <text
              x={DIAL_CX}
              y={DIAL_CY - 30}
              textAnchor="middle"
              dominantBaseline="central"
              fill={previewAccent}
              className={styles.centerValue}
            >
              {previewTitle}
            </text>
            <text
              x={DIAL_CX}
              y={DIAL_CY - 11}
              textAnchor="middle"
              dominantBaseline="central"
              className={styles.centerHint}
            >
              {previewHint}
            </text>
          </svg>

          {baseFooter ? (
            <div className={styles.baseRow}>{baseFooter}</div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
