/** Hash-named build directories whose files keep their own names (vite.config.ts). */
declare const __OCTOSPACE_STATIC_ASSETS__: {
  pdfjs: string;
  cmaps: string;
  ocr: string;
  deck: string;
  aec3: string;
};

export function staticAssetDirectory(
  group: "pdfjs" | "cmaps" | "ocr" | "deck" | "aec3",
): string {
  return new URL(
    `${import.meta.env.BASE_URL}${__OCTOSPACE_STATIC_ASSETS__[group]}`,
    window.location.href,
  ).href;
}
