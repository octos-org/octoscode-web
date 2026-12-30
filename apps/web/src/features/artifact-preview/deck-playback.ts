export interface DeckInfo {
  aspect: number;
  looping: boolean;
  slides: readonly { index: number; steps: number; delay?: number }[];
}

export type Position = { position: number; step: number };

export function moveShow(
  deck: DeckInfo,
  current: Position,
  direction: 1 | -1,
): Position | null {
  const { position, step } = current;
  const steps = deck.slides[position]!.steps;
  if (direction === 1 ? step < steps : step > 0)
    return { position, step: step + direction };
  const length = deck.slides.length;
  const next = position + direction;
  if (!deck.looping && (next < 0 || next >= length)) return null;
  const target = (next + length) % length;
  return {
    position: target,
    step: direction === 1 ? 0 : deck.slides[target]!.steps,
  };
}

export function slideKey(key: string) {
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
    case "PageDown":
    case " ":
    case "Enter":
      return 1;
    case "ArrowLeft":
    case "ArrowUp":
    case "PageUp":
    case "Backspace":
      return -1;
    default:
      return null;
  }
}
