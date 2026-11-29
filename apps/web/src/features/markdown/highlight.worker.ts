import { highlightToHtml } from "./highlight.ts";

self.onmessage = async (
  event: MessageEvent<{ code: string; language: string }>,
) => {
  const { code, language } = event.data;
  try {
    self.postMessage(await highlightToHtml(code, language));
  } catch {
    self.postMessage(undefined);
  }
};
