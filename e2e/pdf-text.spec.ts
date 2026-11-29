import { readFileSync } from "node:fs";
import { expect, test, type Locator } from "@playwright/test";
import {
  FIXTURE_ORIGIN,
  openSessionId,
  previewDelivery,
  startSession,
} from "./fixture-session";

// T-0786: two real one-page PDFs from a delivery run (T-0778). The card's text
// uses the non-embedded STSong-Light with the standard UniGB-UCS2-H CMap; the
// sign is plain English and needs none.
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/pdf/${name}`, import.meta.url));

/** Share of dark pixels in a horizontal band of the page (fractions of height). */
const ink = (canvas: Locator, top: number, bottom: number) =>
  canvas.evaluate(
    (node: HTMLCanvasElement, [top, bottom]) => {
      const y = Math.floor(node.height * top);
      const height = Math.floor(node.height * bottom) - y;
      // Inside the card's border, which is drawn either way.
      const x = Math.floor(node.width * 0.1);
      const { data } = node
        .getContext("2d")!
        .getImageData(x, y, node.width - 2 * x, height);
      let dark = 0;
      for (let index = 0; index < data.length; index += 4)
        if (data[index]! < 128) dark += 1;
      return dark / (data.length / 4);
    },
    [top, bottom],
  );

test("a Chinese PDF draws and reads its text with the bundled CMaps, and English stays the same", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await startSession(page, `/workspace/pdf-text-${Date.now()}`);
  const sessionId = await openSessionId(page);
  for (const [name, band, text] of [
    [
      "registration_card.pdf",
      [0.08, 0.25],
      /报到\s+Registration\s+时间\s+Time:08:45\s+地点\s+Venue:B-12/,
    ],
    ["pickup_sign.pdf", [0.25, 0.5], /PICKUP DESK\s+Level 2\s+Open 14:30/],
  ] as const) {
    const { preview } = await previewDelivery(
      page,
      sessionId,
      name,
      fixture(name),
    );
    const canvas = preview.getByRole("img", { name: `Page 1 of ${name}` });
    await expect.poll(() => ink(canvas, ...band)).toBeGreaterThan(0.005);
    await preview.getByText("Page text", { exact: true }).click();
    await expect(preview.locator("pre")).toHaveText(text);
    await expect(preview.getByRole("alert")).toHaveCount(0);
  }
  // The CMaps come with the app; nothing is fetched from anywhere else.
  const cmaps = requests.filter((url) => url.endsWith(".bcmap"));
  expect(cmaps.map((url) => url.split("/").pop()).sort()).toEqual([
    "Adobe-GB1-UCS2.bcmap",
    "UniGB-UCS2-H.bcmap",
  ]);
  for (const url of cmaps) expect(new URL(url).pathname).toMatch(/\/cmaps-/);
  const origins = [FIXTURE_ORIGIN, new URL(page.url()).origin];
  expect(
    requests.filter((url) => !origins.includes(new URL(url).origin)),
  ).toEqual([]);

  // A broken file still says so.
  const { preview } = await previewDelivery(
    page,
    sessionId,
    "broken.pdf",
    Buffer.from("%PDF-1.4\nnot a PDF\n"),
  );
  await expect(preview.getByRole("alert")).toContainText(
    "The PDF couldn't be rendered.",
  );
});
