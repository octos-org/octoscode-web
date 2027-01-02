import { strToU8, zipSync } from "fflate";
import type { DeckInfo } from "../features/artifact-preview/deck-playback.ts";
import { report as path } from "../../../../test-fixtures/workspace.ts";

/** A real 1×1 PNG shared by binary archive test inputs. */
export const png = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  ),
  (c) => c.charCodeAt(0),
);

export const svg = strToU8("<svg xmlns='http://www.w3.org/2000/svg'/>");
export const slide = "ppt/slides/slide1.xml";
export const xml = strToU8("海岬".repeat(3000));
export function archive(parts: Record<string, Uint8Array>) {
  return zipSync(parts, { level: 0 });
}
export const show: DeckInfo = {
  aspect: 16 / 9,
  looping: false,
  slides: [
    { index: 5, steps: 1 },
    { index: 1, steps: 0 },
  ],
};

export const report = {
  name: "report.md",
  path,
  text: "# Title\n\n| A | B |\n| - | - |\n| 1 | 2 |",
};
export const stylesheet = `
      @import url("https://evil.example/a.css");
      :root { --accent: #3f7f00; }
      .hero { background: linear-gradient(135deg, #0f1b0d, #1d3316); }
      .leak { background-image: url("https://evil.example/px.png"); }
      .chart path { fill: url(#stockFill); }
      .break { content: "</style><script>alert(1)</script>"; }
      .nested { content: "</st</styleyle><a href='https://breakout.test'>x</a>"; }
    `;
