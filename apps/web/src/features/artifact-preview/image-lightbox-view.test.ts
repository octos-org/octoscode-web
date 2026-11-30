import { expect, test } from "vitest";
import {
  clampLightboxView,
  DEFAULT_LIGHTBOX_VIEW,
  honestImageLabel,
  MAX_ZOOM,
  panLightboxView,
  pinchLightboxView,
  stepLightboxZoom,
} from "./image-lightbox-view.ts";

test("image-lightbox-view enforces zoom/pan bounds, pinch math, and honest alt fallback", () => {
  const tall = {
    stageWidth: 390,
    stageHeight: 700,
    imageWidth: 160,
    imageHeight: 700,
  };
  expect(stepLightboxZoom(DEFAULT_LIGHTBOX_VIEW, "out", tall).scale).toBe(1);
  expect(stepLightboxZoom(DEFAULT_LIGHTBOX_VIEW, "in", tall).scale).toBeCloseTo(
    1.25,
  );
  expect(clampLightboxView({ scale: 9, x: 9999, y: -9999 }, tall)).toEqual({
    scale: MAX_ZOOM,
    x: 205,
    y: -1400,
  });
  expect(panLightboxView(DEFAULT_LIGHTBOX_VIEW, 80, 80, tall)).toEqual(
    DEFAULT_LIGHTBOX_VIEW,
  );
  const pinched = pinchLightboxView(
    DEFAULT_LIGHTBOX_VIEW,
    { x: -30, y: 0 },
    { x: 30, y: 0 },
    { x: -60, y: 10 },
    { x: 60, y: 10 },
    tall,
  );
  expect([Math.round(pinched.scale), Math.round(pinched.y)]).toEqual([2, 10]);
  expect([
    honestImageLabel("  Q3 Revenue  ", "chart.png"),
    honestImageLabel("   ", "chart.png"),
    honestImageLabel(undefined, "diagram.svg"),
  ]).toEqual(["Q3 Revenue", "chart.png", "diagram.svg"]);
});
