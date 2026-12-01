import { readFileSync } from "node:fs";
import { expect, type Locator, type Page } from "@playwright/test";
import {
  FIXTURE_ORIGIN,
  openSessionId,
  previewDelivery,
  startSession,
} from "./fixture-session";

function darkPixelFraction(canvas: Locator, band?: readonly [number, number]) {
  // Text samples have a drawn border, so sample inside it. Scans use the whole page.
  return canvas.evaluate(
    (node: HTMLCanvasElement, { top, bottom, inset }) => {
      const x = Math.floor(node.width * inset);
      const y = Math.floor(node.height * top);
      const height = Math.floor(node.height * bottom) - y;
      const { data } = node
        .getContext("2d")!
        .getImageData(x, y, node.width - 2 * x, height);
      let dark = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i]! < 128) dark += 1;
      return dark / (data.length / 4);
    },
    { top: band?.[0] ?? 0, bottom: band?.[1] ?? 1, inset: band ? 0.1 : 0 },
  );
}

/** Capture requests from initial navigation so the spec can check local-only rendering. */
export async function startPdfSession(page: Page, cwd: string) {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await startSession(page, cwd);
  const sessionId = await openSessionId(page);
  return {
    sessionId,
    requests,
    expectLocalRequests() {
      const origins = [FIXTURE_ORIGIN, new URL(page.url()).origin];
      expect(
        requests.filter((url) => !origins.includes(new URL(url).origin)),
      ).toEqual([]);
    },
    async openPageText(
      directory: "pdf" | "scanned",
      name: string,
      minimumInk: number,
      band?: readonly [number, number],
    ) {
      const body = readFileSync(
        new URL(`./fixtures/${directory}/${name}`, import.meta.url),
      );
      const { preview } = await previewDelivery(page, sessionId, name, {
        body,
      });
      const canvas = preview.getByRole("img", { name: `Page 1 of ${name}` });
      await expect
        .poll(() => darkPixelFraction(canvas, band))
        .toBeGreaterThan(minimumInk);
      await preview.getByText("Page text", { exact: true }).click();
      return preview;
    },
  };
}
