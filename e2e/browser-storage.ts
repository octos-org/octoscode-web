import type { Page } from "@playwright/test";

export async function secretLeakState(page: Page, secret: string) {
  return page.evaluate((candidate) => {
    const storageContains = (storage: Storage) =>
      Object.entries(storage).some(
        ([key, value]) =>
          key.includes(candidate) || String(value).includes(candidate),
      );

    return {
      dom: document.documentElement.outerHTML.includes(candidate),
      local: storageContains(window.localStorage),
      session: storageContains(window.sessionStorage),
    };
  }, secret);
}

export function storedBrowserData(page: Page) {
  return page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
}
