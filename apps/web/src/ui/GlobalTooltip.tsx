import { useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./GlobalTooltip.module.css";

type TipSide = "top" | "bottom" | "left" | "right";

interface ActiveTip {
  anchor: HTMLElement;
  text: string;
  side: TipSide;
}

const VIEWPORT_PAD = 8;
const GAP = 7;
const SHOW_DELAY_MS = 120;
const WARM_WINDOW_MS = 350;

function readSide(el: HTMLElement): TipSide {
  const raw = el.getAttribute("data-tip-side");
  if (raw === "top" || raw === "bottom" || raw === "left" || raw === "right") {
    return raw;
  }
  return "bottom";
}

function findTipAnchor(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest<HTMLElement>("[data-tip]");
  if (!el) return null;
  const text = el.getAttribute("data-tip")?.trim();
  return text ? el : null;
}

function computePosition(
  anchorRect: DOMRect,
  tipWidth: number,
  tipHeight: number,
  preferred: TipSide,
): { left: number; top: number; side: TipSide } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const fits = (side: TipSide): boolean => {
    switch (side) {
      case "right":
        return anchorRect.right + GAP + tipWidth + VIEWPORT_PAD <= vw;
      case "left":
        return anchorRect.left - GAP - tipWidth - VIEWPORT_PAD >= 0;
      case "top":
        return anchorRect.top - GAP - tipHeight - VIEWPORT_PAD >= 0;
      case "bottom":
        return anchorRect.bottom + GAP + tipHeight + VIEWPORT_PAD <= vh;
    }
  };

  const flip: Record<TipSide, TipSide> = {
    right: "left",
    left: "right",
    top: "bottom",
    bottom: "top",
  };

  const side = fits(preferred)
    ? preferred
    : fits(flip[preferred])
      ? flip[preferred]
      : preferred;

  let left = 0;
  let top = 0;
  switch (side) {
    case "right":
      left = anchorRect.right + GAP;
      top = anchorRect.top + (anchorRect.height - tipHeight) / 2;
      break;
    case "left":
      left = anchorRect.left - GAP - tipWidth;
      top = anchorRect.top + (anchorRect.height - tipHeight) / 2;
      break;
    case "top":
      left = anchorRect.left + (anchorRect.width - tipWidth) / 2;
      top = anchorRect.top - GAP - tipHeight;
      break;
    case "bottom":
      left = anchorRect.left + (anchorRect.width - tipWidth) / 2;
      top = anchorRect.bottom + GAP;
      break;
  }

  left = Math.max(
    VIEWPORT_PAD,
    Math.min(left, vw - tipWidth - VIEWPORT_PAD),
  );
  top = Math.max(
    VIEWPORT_PAD,
    Math.min(top, vh - tipHeight - VIEWPORT_PAD),
  );
  return { left: Math.round(left), top: Math.round(top), side };
}

/**
 * Viewport-fixed tooltip layer for any control carrying `data-tip`.
 * Avoids `overflow: hidden` clipping in sidebars/rails and replaces slow
 * native `title` delays with crisp, immediate hover & focus-visible hints.
 */
export function GlobalTooltip() {
  const [tip, setTip] = useState<ActiveTip | null>(null);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    side: TipSide;
  } | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const showTimerRef = useRef<number | null>(null);
  const lastHiddenAtRef = useRef(0);
  const activeAnchorRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const clearTimer = () => {
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
    };

    const hide = () => {
      clearTimer();
      if (activeAnchorRef.current) {
        lastHiddenAtRef.current = Date.now();
        activeAnchorRef.current = null;
      }
      setTip(null);
      setCoords(null);
    };

    const scheduleShow = (anchor: HTMLElement, immediate: boolean) => {
      const text = anchor.getAttribute("data-tip")?.trim();
      if (!text) {
        hide();
        return;
      }
      if (activeAnchorRef.current === anchor) {
        setTip((prev) =>
          prev && prev.anchor === anchor && prev.text === text
            ? prev
            : { anchor, text, side: readSide(anchor) },
        );
        return;
      }
      clearTimer();
      const side = readSide(anchor);
      const warm =
        activeAnchorRef.current !== null ||
        Date.now() - lastHiddenAtRef.current < WARM_WINDOW_MS;
      const showNow = () => {
        if (!anchor.isConnected) return;
        const latest = anchor.getAttribute("data-tip")?.trim();
        if (!latest) return;
        activeAnchorRef.current = anchor;
        setTip({ anchor, text: latest, side });
      };
      if (immediate || warm) {
        showNow();
      } else {
        showTimerRef.current = window.setTimeout(showNow, SHOW_DELAY_MS);
      }
    };

    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const anchor = findTipAnchor(event.target);
      if (!anchor) {
        if (activeAnchorRef.current) hide();
        return;
      }
      scheduleShow(anchor, false);
    };

    const onPointerOut = (event: PointerEvent) => {
      const current = activeAnchorRef.current;
      if (!current && showTimerRef.current === null) return;
      const next = findTipAnchor(event.relatedTarget);
      if (next && next === current) return;
      if (!next) hide();
    };

    const onFocusIn = (event: FocusEvent) => {
      const anchor = findTipAnchor(event.target);
      if (!anchor) return;
      if (typeof anchor.matches === "function" && anchor.matches(":focus-visible")) {
        scheduleShow(anchor, true);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };

    document.addEventListener("pointerover", onPointerOver, true);
    document.addEventListener("pointerout", onPointerOut, true);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", hide, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("blur", hide);

    return () => {
      clearTimer();
      document.removeEventListener("pointerover", onPointerOver, true);
      document.removeEventListener("pointerout", onPointerOut, true);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", hide, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("blur", hide);
    };
  }, []);

  useLayoutEffect(() => {
    if (!tip || !tipRef.current || !tip.anchor.isConnected) return;
    const anchorRect = tip.anchor.getBoundingClientRect();
    if (anchorRect.width === 0 && anchorRect.height === 0) return;
    const tipRect = tipRef.current.getBoundingClientRect();
    setCoords(
      computePosition(anchorRect, tipRect.width, tipRect.height, tip.side),
    );
  }, [tip]);

  if (!tip) return null;

  return (
    <div
      ref={tipRef}
      role="tooltip"
      className={styles.tooltip}
      data-side={coords?.side ?? tip.side}
      data-ready={coords ? "true" : "false"}
      style={
        coords
          ? { left: `${coords.left}px`, top: `${coords.top}px` }
          : { left: "-9999px", top: "-9999px" }
      }
    >
      {tip.text}
    </div>
  );
}
