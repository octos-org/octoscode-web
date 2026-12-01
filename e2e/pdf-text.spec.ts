import { expect, test } from "@playwright/test";
import { previewDelivery } from "./fixture-session";
import { startPdfSession } from "./pdf-preview";

// The card uses STSong-Light with UniGB-UCS2-H. The English sign needs no CMap.
test("a Chinese PDF draws and reads its text with the bundled CMaps, and English stays the same", async ({
  page,
}) => {
  const pdf = await startPdfSession(page, `/workspace/pdf-text-${Date.now()}`);
  for (const [name, band, text] of [
    [
      "registration_card.pdf",
      [0.08, 0.25],
      /报到\s+Registration\s+时间\s+Time:08:45\s+地点\s+Venue:B-12/,
    ],
    ["pickup_sign.pdf", [0.25, 0.5], /PICKUP DESK\s+Level 2\s+Open 14:30/],
  ] as const) {
    const preview = await pdf.openPageText("pdf", name, 0.005, band);
    await expect(preview.locator("pre")).toHaveText(text);
    await expect(preview.getByRole("alert")).toHaveCount(0);
  }
  // The CMaps come with the app; nothing is fetched from anywhere else.
  const cmaps = pdf.requests.filter((url) => url.endsWith(".bcmap"));
  expect(cmaps.map((url) => url.split("/").pop()).sort()).toEqual([
    "Adobe-GB1-UCS2.bcmap",
    "UniGB-UCS2-H.bcmap",
  ]);
  for (const url of cmaps) expect(new URL(url).pathname).toMatch(/\/cmaps-/);
  pdf.expectLocalRequests();

  // A broken file still says so.
  const { preview } = await previewDelivery(page, pdf.sessionId, "broken.pdf", {
    body: Buffer.from("%PDF-1.4\nnot a PDF\n"),
  });
  await expect(preview.getByRole("alert")).toContainText(
    "The PDF couldn't be rendered.",
  );
});
