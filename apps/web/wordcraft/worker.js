// Read-only WordCraft WebAssembly worker.
// Reuses the shared Inter and NotoSansSC fonts from the DeckCraft asset directory
// so zero duplicate font files are shipped in the production bundle.
import init, { WordDoc, add_font } from "./word.js";

let fontsLoaded = false;
let doc;

async function loadFont(baseUrl, file) {
  const response = await fetch(new URL(file, baseUrl));
  if (!response.ok) throw new Error(`Could not load document font: ${file}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function ensureFonts(fontBaseUrl) {
  if (fontsLoaded) return;
  const [latin, chinese] = await Promise.all([
    loadFont(fontBaseUrl, "Inter-400.ttf"),
    loadFont(fontBaseUrl, "NotoSansSC-Regular.ttf"),
  ]);
  add_font("Inter-400.ttf", latin);
  add_font("NotoSansSC-Regular.ttf", chinese);
  fontsLoaded = true;
}

self.onmessage = async ({ data }) => {
  const { requestId, type } = data;
  try {
    if (type === "open") {
      await init();
      if (data.fontBaseUrl) {
        await ensureFonts(data.fontBaseUrl);
      }
      const bytes = new Uint8Array(data.buffer);
      if (doc) {
        doc.free();
        doc = undefined;
      }
      doc = new WordDoc(bytes, data.name || "document.docx");
      const count = doc.count;
      const aspects = [];
      for (let i = 0; i < count; i += 1) {
        aspects.push(doc.page_aspect(i));
      }
      self.postMessage({
        requestId,
        type: "open",
        count,
        aspects,
      });
      return;
    }
    if (!doc) throw new Error("No document open");
    if (type === "draw") {
      const frame = doc.draw(data.page ?? 0, data.width ?? 900);
      const { width, height } = frame;
      const pixels = frame.pixels();
      self.postMessage(
        {
          requestId,
          type: "frame",
          page: data.page ?? 0,
          width,
          height,
          pixels,
        },
        [pixels.buffer],
      );
      return;
    }
    if (type === "text") {
      self.postMessage({
        requestId,
        type: "text",
        text: doc.plain_text(),
      });
      return;
    }
    throw new Error(`Unknown word worker request: ${String(type)}`);
  } catch (reason) {
    self.postMessage({
      requestId,
      type: "error",
      error:
        reason instanceof Error
          ? reason.message
          : typeof reason === "string"
            ? reason
            : "Document preview failed",
    });
  }
};
