import { describe, expect, it } from "vitest";
import { moveShow, type DeckInfo } from "./deck-playback.ts";

const show: DeckInfo = {
  aspect: 16 / 9,
  looping: false,
  slides: [
    { index: 5, steps: 1 },
    { index: 1, steps: 0 },
  ],
};

describe("presentation navigation", () => {
  it("finishes click builds before advancing and returns to the last build", () => {
    const start = { position: 0, step: 0 };
    const revealed = { position: 0, step: 1 };
    const end = { position: 1, step: 0 };
    expect(moveShow(show, start, 1)).toEqual(revealed);
    expect(moveShow(show, revealed, 1)).toEqual(end);
    expect(moveShow(show, end, -1)).toEqual(revealed);
    expect(moveShow(show, revealed, -1)).toEqual(start);
    expect(moveShow(show, start, -1)).toBeNull();
    expect(moveShow(show, end, 1)).toBeNull();
  });

  it("wraps in both directions only for a looping presentation", () => {
    const loop = { ...show, looping: true };
    const start = { position: 0, step: 0 };
    const end = { position: 1, step: 0 };
    expect(moveShow(loop, start, -1)).toEqual(end);
    expect(moveShow(loop, end, 1)).toEqual(start);
  });
});
