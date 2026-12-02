import { expect, test } from "vitest";
import * as view from "./image-lightbox-view.ts";

test("image-lightbox-view enforces zoom/pan bounds, pinch math, and honest alt fallback", () => {
  const b = {
    stageWidth: 390,
    stageHeight: 700,
    imageWidth: 160,
    imageHeight: 700,
  };
  const d = view.DEFAULT_LIGHTBOX_VIEW;
  expect(view.stepLightboxZoom(d, "out", b).scale).toBe(1);
  expect(view.stepLightboxZoom(d, "in", b).scale).toBeCloseTo(1.25);
  expect(view.clampLightboxView({ scale: 9, x: 9999, y: -9999 }, b)).toEqual({
    scale: view.MAX_ZOOM,
    x: 205,
    y: -1400,
  });
  expect(view.panLightboxView(d, 80, 80, b)).toEqual(d);
  const p = view.pinchLightboxView(
    d,
    { x: -30, y: 0 },
    { x: 30, y: 0 },
    { x: -60, y: 10 },
    { x: 60, y: 10 },
    b,
  );
  expect([Math.round(p.scale), Math.round(p.y)]).toEqual([2, 10]);
  expect([
    view.honestImageLabel("  Q3 Revenue  ", "chart.png"),
    view.honestImageLabel("   ", "chart.png"),
    view.honestImageLabel(undefined, "diagram.svg"),
  ]).toEqual(["Q3 Revenue", "chart.png", "diagram.svg"]);
});
