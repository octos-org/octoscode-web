import { renderMermaidSVG, type RenderOptions } from "beautiful-mermaid";
import { firstMermaidLine } from "./mermaid-detect.ts";

export { isMermaidCodeBlock } from "./mermaid-detect.ts";

export type MermaidDiagramKind =
  "flowchart" | "sequence" | "state" | "class" | "er" | "xychart" | "mermaid";

export type MermaidRenderResult =
  | { ok: true; svg: string; kind: MermaidDiagramKind }
  | { ok: false; error: string; kind: MermaidDiagramKind };

export function detectMermaidKind(code: string): MermaidDiagramKind {
  const first = firstMermaidLine(code).toLowerCase();
  if (/^(?:flowchart|graph)\b/.test(first)) return "flowchart";
  if (/^sequencediagram\b/.test(first)) return "sequence";
  if (/^statediagram(?:-v2)?\b/.test(first)) return "state";
  if (/^classdiagram\b/.test(first)) return "class";
  if (/^erdiagram\b/.test(first)) return "er";
  if (/^xychart(?:-beta)?\b/.test(first)) return "xychart";
  return "mermaid";
}

function paletteForTheme(mode: "light" | "dark"): RenderOptions {
  if (mode === "dark") {
    return {
      bg: "#161616",
      fg: "#f9fafb",
      accent: "#679efe",
      surface: "#242424",
      border: "#3b3f47",
      line: "#9ca3af",
      muted: "#a1a1a1",
      font: "system-ui",
      padding: 28,
    };
  }
  return {
    bg: "#ffffff",
    fg: "#0f1115",
    accent: "#3564c6",
    surface: "#f5f7fa",
    border: "#d4d8df",
    line: "#5f646b",
    muted: "#61666b",
    font: "system-ui",
    padding: 28,
  };
}

/**
 * Strip external font @import rules and reject active content so the resulting
 * SVG is 100% self-contained, offline-safe, and inert under strict CSP.
 */
export function sanitizeMermaidSvg(raw: string): string {
  const withoutExternalImports = raw
    .replace(/@import\s+url\([^)]*\)\s*;?\s*/gi, "")
    .replace(
      /font-family:\s*'system-ui',\s*system-ui,\s*sans-serif;/g,
      "font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', system-ui, sans-serif;",
    );
  if (
    /<(?:script|foreignObject|iframe|object|embed)\b/i.test(
      withoutExternalImports,
    ) ||
    /\son[a-z]+\s*=/i.test(withoutExternalImports) ||
    /javascript:/i.test(withoutExternalImports)
  ) {
    throw new Error("Generated SVG contained disallowed active content");
  }
  return withoutExternalImports;
}

export function renderSafeMermaidSvg(
  code: string,
  mode: "light" | "dark",
): MermaidRenderResult {
  const trimmed = code.trim();
  const kind = detectMermaidKind(trimmed);
  if (!trimmed) {
    return { ok: false, error: "Empty diagram", kind };
  }
  try {
    const rawSvg = renderMermaidSVG(trimmed, paletteForTheme(mode));
    const svg = sanitizeMermaidSvg(rawSvg);
    return { ok: true, svg, kind };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to render Mermaid diagram";
    return { ok: false, error: message, kind };
  }
}
