import { expect, test, type Locator } from "@playwright/test";
import { startPdfSession } from "./pdf-preview";

async function recognize(preview: Locator, language = "English") {
  await preview.getByLabel("Language").selectOption({ label: language });
  await preview
    .getByRole("button", { name: "Recognize text on page 1" })
    .click();
}

test("renders black-and-white and JPEG 2000 scans and reads them in the browser", async ({
  page,
}) => {
  const pdf = await startPdfSession(
    page,
    `/workspace/scanned-pdf-${Date.now()}`,
  );
  async function openScan(name: string) {
    const preview = await pdf.openPageText("scanned", name, 0.002);
    await expect(
      preview.getByText(/This page has no text layer/),
    ).toBeVisible();
    return preview;
  }
  await openScan("scan-jpx.pdf");

  const english = await openScan("scan-en.pdf");
  await recognize(english);
  await expect(
    english.getByText(
      /Text recognized on page 1 in this browser \(\d+% confidence\)/,
    ),
  ).toBeVisible();
  await expect(english.locator("pre").last()).toContainText(
    "Revenue for the quarter was 184,300 dollars, up 12.4 percent.",
  );

  const chinese = await openScan("scan-zh.pdf");
  await recognize(chinese, "Chinese and English");
  await expect(chinese.locator("pre").last()).toContainText(
    "宁波仓库十月共发出三千九百一十二个订单",
  );

  const photo = await openScan("photo.pdf");
  await recognize(photo);
  await expect(
    photo.getByText(/No reliable text was recognized on page 1/),
  ).toBeVisible();

  // Only the app and the fixture Core; no PDF, image or text goes elsewhere.
  pdf.expectLocalRequests();
  const stored = await page.evaluate(async () => ({
    caches: await caches.keys(),
    databases: await indexedDB.databases(),
    text: JSON.stringify({ ...localStorage, ...sessionStorage }),
  }));
  expect(stored.caches).toEqual([]);
  expect(stored.databases).toEqual([]);
  expect(stored.text).not.toMatch(/Ningbo|宁波/);
});
