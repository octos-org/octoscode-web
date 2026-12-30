import { show } from "../../test-fixtures/documents.ts";
import { it, expect } from "vitest";
import { moveShow } from "./deck-playback.ts";

it.each([false, true])(
  "resolves click builds before changing slides (looping %s)",
  (looping) => {
    const deck = { ...show, looping };
    const start = { position: 0, step: 0 },
      revealed = { position: 0, step: 1 },
      end = { position: 1, step: 0 };
    const states = [start, revealed, end];
    expect(states.map((s) => moveShow(deck, s, 1))).toEqual([
      revealed,
      end,
      looping ? start : null,
    ]);
    expect(states.map((s) => moveShow(deck, s, -1))).toEqual([
      looping ? end : null,
      start,
      revealed,
    ]);
  },
);
