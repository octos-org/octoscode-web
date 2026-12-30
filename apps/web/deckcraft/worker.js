// This module and its renderer are served together from the deck asset directory.
// One worker per open deck keeps embedded fonts and WASM memory document-local.
import init, { Deck } from "./deck.js";

async function font(file) {
  const response = await fetch(new URL(file, import.meta.url));
  if (!response.ok) throw new Error("Could not load presentation font");
  return new Uint8Array(await response.arrayBuffer());
}

async function open(blob) {
  const [, bytes, latin, chinese] = await Promise.all([
    init(),
    blob.arrayBuffer(),
    font("Inter-400.ttf"),
    font("NotoSansSC-Regular.ttf"),
  ]);
  const deck = new Deck(new Uint8Array(bytes));
  deck.add_font(latin);
  deck.add_font(chinese);
  return deck;
}

let deck;
self.onmessage = async ({ data }) => {
  try {
    if (data.kind === "open") {
      deck = await open(data.blob);
      const order = Array.from(deck.order());
      if (order.length === 0) throw new Error("Empty show");
      self.postMessage({
        kind: "ready",
        aspect: deck.aspect,
        looping: deck.looping(),
        slides: order.map((i) => ({
          index: i,
          steps: deck.clicks(i),
          delay: deck.delay_ms(i),
        })),
      });
      return;
    }
    const frame = deck.draw(data.slide, data.width, data.step);
    const { width, height } = frame;
    const pixels = frame.pixels();
    self.postMessage({ kind: "frame", id: data.id, width, height, pixels }, [
      pixels.buffer,
    ]);
  } catch {
    self.postMessage({ kind: "error" });
  }
};
