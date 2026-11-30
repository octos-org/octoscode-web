import { sanitizeSandboxMarkup } from "./sandbox-markup.ts";

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 5;
export const ZOOM_STEP = 1.25;
export const DOUBLE_TAP_ZOOM = 2.5;
export const KEYBOARD_PAN_STEP = 80;
export const DRAG_THRESHOLD_PX = 6;

export interface LightboxView {
  scale: number;
  x: number;
  y: number;
}

export interface LightboxBounds {
  stageWidth: number;
  stageHeight: number;
  imageWidth: number;
  imageHeight: number;
}

export interface Point {
  x: number;
  y: number;
}

export const DEFAULT_LIGHTBOX_VIEW: LightboxView = {
  scale: MIN_ZOOM,
  x: 0,
  y: 0,
};

export function clampZoom(scale: number): number {
  if (!Number.isFinite(scale)) return MIN_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
}

/**
 * Keep a zoomed image reachable within its stage: at fit scale (100%) center it
 * cleanly; when zoomed past the stage, clamp pan offsets to the overflowing
 * edges so neither tall screenshots nor wide charts can get lost off-screen.
 */
export function clampLightboxView(
  view: LightboxView,
  bounds: LightboxBounds,
): LightboxView {
  const scale = clampZoom(view.scale);
  if (scale <= MIN_ZOOM + 0.001) {
    return DEFAULT_LIGHTBOX_VIEW;
  }
  const scaledWidth = bounds.imageWidth * scale;
  const scaledHeight = bounds.imageHeight * scale;
  const maxX = Math.max(0, (scaledWidth - bounds.stageWidth) / 2);
  const maxY = Math.max(0, (scaledHeight - bounds.stageHeight) / 2);
  const x = Math.min(maxX, Math.max(-maxX, view.x));
  const y = Math.min(maxY, Math.max(-maxY, view.y));
  return { scale, x, y };
}

export function zoomAroundPoint(
  view: LightboxView,
  nextScale: number,
  pointFromCenter: Point,
  bounds: LightboxBounds,
): LightboxView {
  const clampedScale = clampZoom(nextScale);
  if (clampedScale <= MIN_ZOOM + 0.001) return DEFAULT_LIGHTBOX_VIEW;
  const ratio = clampedScale / view.scale;
  const x = pointFromCenter.x - (pointFromCenter.x - view.x) * ratio;
  const y = pointFromCenter.y - (pointFromCenter.y - view.y) * ratio;
  return clampLightboxView({ scale: clampedScale, x, y }, bounds);
}

export function stepLightboxZoom(
  view: LightboxView,
  direction: "in" | "out",
  bounds: LightboxBounds,
): LightboxView {
  const target =
    direction === "in" ? view.scale * ZOOM_STEP : view.scale / ZOOM_STEP;
  const snapped =
    direction === "out" && target < 1.06
      ? MIN_ZOOM
      : direction === "in" && target > MAX_ZOOM - 0.06
        ? MAX_ZOOM
        : Math.round(target * 100) / 100;
  return zoomAroundPoint(view, snapped, { x: 0, y: 0 }, bounds);
}

export function panLightboxView(
  view: LightboxView,
  dx: number,
  dy: number,
  bounds: LightboxBounds,
): LightboxView {
  if (view.scale <= MIN_ZOOM + 0.001) return DEFAULT_LIGHTBOX_VIEW;
  return clampLightboxView(
    { scale: view.scale, x: view.x + dx, y: view.y + dy },
    bounds,
  );
}

/**
 * Apply a two-finger pinch gesture: scale proportionally to the finger distance
 * change while keeping the pinch midpoint anchored as the fingers move.
 */
export function pinchLightboxView(
  view: LightboxView,
  prevA: Point,
  prevB: Point,
  currA: Point,
  currB: Point,
  bounds: LightboxBounds,
): LightboxView {
  const prevDist = Math.hypot(prevB.x - prevA.x, prevB.y - prevA.y);
  const currDist = Math.hypot(currB.x - currA.x, currB.y - currA.y);
  if (prevDist < 1 || currDist < 1) return view;
  const prevMid = { x: (prevA.x + prevB.x) / 2, y: (prevA.y + prevB.y) / 2 };
  const currMid = { x: (currA.x + currB.x) / 2, y: (currA.y + currB.y) / 2 };
  const zoomed = zoomAroundPoint(
    view,
    view.scale * (currDist / prevDist),
    prevMid,
    bounds,
  );
  return panLightboxView(
    zoomed,
    currMid.x - prevMid.x,
    currMid.y - prevMid.y,
    bounds,
  );
}

/**
 * Honest image label: prefer author-supplied alt text when present, otherwise
 * fall back to the real file name without fabricating a visual description.
 */
export function honestImageLabel(
  alt: string | undefined,
  name: string,
): string {
  const trimmedAlt = alt?.trim();
  if (trimmedAlt) return trimmedAlt;
  const trimmedName = name.trim();
  return trimmedName || "image";
}

/**
 * Sanitize an SVG document through the same offline-safe sanitizer used by
 * SandboxPreview, then serialize the sanitized <svg> element to an XML blob so
 * <img> can render crisp zoomable vector graphics without executing scripts.
 */
export function sanitizedSvgBlob(source: string): Blob | null {
  const sanitized = sanitizeSandboxMarkup(source, "svg");
  const doc = new DOMParser().parseFromString(sanitized, "text/html");
  const svg = doc.querySelector("svg");
  if (!svg) return null;
  if (!svg.getAttribute("xmlns")) {
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }
  const xml = new XMLSerializer().serializeToString(svg);
  return new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
}
