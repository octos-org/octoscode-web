const MERMAID_LANGUAGES = new Set(["mermaid", "mmd"]);

export function firstMermaidLine(code: string): string {
  for (const raw of code.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("%%")) continue;
    return line;
  }
  return "";
}

/**
 * Identify fenced code blocks that should render via the Mermaid SVG engine.
 * Kept dependency-free so MarkdownBody never loads the Mermaid bundle until
 * a message actually contains a diagram.
 */
export function isMermaidCodeBlock(
  language: string | undefined,
  code: string,
): boolean {
  const normalized = language?.trim().toLowerCase();
  if (!normalized) return false;
  if (MERMAID_LANGUAGES.has(normalized)) return true;
  if (normalized === "flowchart") {
    return /^(?:flowchart|graph)\b/i.test(firstMermaidLine(code));
  }
  return false;
}
