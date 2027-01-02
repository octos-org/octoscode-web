import DOMPurify from "dompurify";

const NAVIGATION_TAGS = [
  "a",
  "area",
  "base",
  "form",
  "iframe",
  "link",
  "meta",
  "object",
  "embed",
];
const URL_ATTRIBUTES = [
  "action",
  "background",
  "data",
  "formaction",
  "href",
  "ping",
  "poster",
  "srcset",
  "target",
  "xlink:href",
];
const SCRIPT_TAG_RE = /<script\b/i;

/**
 * Strips network-fetching, breakout, and legacy script CSS constructs while
 * preserving safe layout/theme CSS and local `#id` SVG gradient references.
 */
export function sanitizeSandboxCss(css: string): string {
  let out = css.replace(/\/\*[\s\S]*?\*\//g, "");
  // Loop until fixed point so nested `@im@import;port` or `</st</styleyle>`
  // constructs cannot reassemble forbidden directives or tag closings.
  let previous: string;
  do {
    previous = out;
    out = out
      .replace(/@import\b[^;]*(?:;|$)/gi, "")
      .replace(/url\s*\(([^)]*)\)/gi, (match, raw: string) => {
        const trimmed = raw.trim().replace(/^['"]|['"]$/g, "");
        return /^#[A-Za-z0-9_-]+$/.test(trimmed) ? match : "none";
      })
      .replace(/expression\s*\([^)]*\)/gi, "")
      .replace(/-moz-binding\s*:[^;]*(?:;|$)/gi, "")
      .replace(/behavior\s*:[^;]*(?:;|$)/gi, "")
      .replace(/<\/style/gi, "");
  } while (out !== previous);
  // Escape any remaining `<` as CSS `\3c ` so HTML tag breakout from `<style>`
  // is structurally impossible.
  return out.replace(/</g, "\\3c ");
}

function sanitizeImageSrcAttributes(root: Document): void {
  for (const element of root.querySelectorAll("[src]")) {
    const value = element.getAttribute("src") ?? "";
    if (
      element.localName !== "img" ||
      !/^data:image\/(?:png|gif|jpe?g|webp);base64,/i.test(value)
    ) {
      element.removeAttribute("src");
    }
  }
}

function sanitizeInlineStyleAttributes(root: Document): void {
  for (const element of root.querySelectorAll("[style]")) {
    const cleaned = sanitizeSandboxCss(
      element.getAttribute("style") ?? "",
    ).trim();
    if (cleaned) element.setAttribute("style", cleaned);
    else element.removeAttribute("style");
  }
}

/**
 * CSP does not block a sandboxed frame's own link navigation. Remove every
 * navigation/subresource URL before srcdoc parsing, not only script elements.
 */
export function sanitizeSandboxMarkup(
  source: string,
  profile: "html" | "svg" = "html",
): string {
  const sanitized = DOMPurify.sanitize(source, {
    USE_PROFILES: profile === "svg" ? { svg: true } : { html: true, svg: true },
    FORBID_TAGS: [
      ...NAVIGATION_TAGS,
      "style",
      "script",
      "input",
      "button",
      "foreignObject",
      "use",
      "image",
      "feImage",
      "math",
    ],
    FORBID_ATTR: ["style", ...URL_ATTRIBUTES],
  });
  const document = new DOMParser().parseFromString(sanitized, "text/html");
  sanitizeImageSrcAttributes(document);
  return document.body.innerHTML;
}

/**
 * Sanitizes a self-contained HTML artifact for script-free (`sandbox=""`)
 * styled preview: preserves sanitized `<style>` blocks and inline styles so
 * reports, tables, cards, and SVG CSS variables render faithfully while
 * keeping scripts, forms, navigation, and network access completely inert.
 */
export function sanitizeSandboxHtml(source: string): {
  body: string;
  styles: string;
  hasScripts: boolean;
} {
  const parsedSource = new DOMParser().parseFromString(source, "text/html");
  const styles: string[] = [];
  for (const styleEl of parsedSource.querySelectorAll("style")) {
    if (styleEl.closest("template, noscript, script, textarea, title")) {
      continue;
    }
    const cleaned = sanitizeSandboxCss(styleEl.textContent ?? "").trim();
    if (cleaned) styles.push(cleaned);
  }
  const hasScripts =
    parsedSource.querySelector("script") !== null || SCRIPT_TAG_RE.test(source);
  const sanitized = DOMPurify.sanitize(source, {
    USE_PROFILES: { html: true, svg: true },
    FORBID_TAGS: [
      ...NAVIGATION_TAGS,
      "style",
      "script",
      "foreignObject",
      "use",
      "image",
      "feImage",
      "math",
    ],
    FORBID_ATTR: [...URL_ATTRIBUTES],
  });
  const document = new DOMParser().parseFromString(sanitized, "text/html");
  sanitizeImageSrcAttributes(document);
  sanitizeInlineStyleAttributes(document);
  return {
    body: document.body.innerHTML,
    styles: styles.join("\n"),
    hasScripts,
  };
}

const INTERACTIVE_CSP =
  "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; font-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";

const INTERACTIVE_FORBIDDEN_ATTRS = new Set([
  "action",
  "background",
  "data",
  "formaction",
  "ping",
  "poster",
  "srcset",
  "xlink:href",
]);

/**
 * Prepares an opt-in interactive HTML document for an opaque-origin
 * (`sandbox="allow-scripts"`, no `allow-same-origin`) offline frame. Strips
 * external scripts, stylesheets, navigation targets, and subresource URLs,
 * and prepends an offline CSP before any inline script can execute.
 */
export function prepareInteractiveSandboxHtml(source: string): string {
  const doc = new DOMParser().parseFromString(source, "text/html");
  for (const element of doc.querySelectorAll(
    "area, base, iframe, object, embed, link, form, foreignObject, use, image, feImage, meta[http-equiv]",
  )) {
    element.remove();
  }
  for (const script of doc.querySelectorAll("script")) {
    if (
      script.hasAttribute("src") ||
      script.hasAttribute("href") ||
      script.hasAttribute("xlink:href")
    ) {
      script.remove();
    }
  }
  for (const styleEl of doc.querySelectorAll("style")) {
    styleEl.textContent = sanitizeSandboxCss(styleEl.textContent ?? "");
  }
  sanitizeInlineStyleAttributes(doc);
  sanitizeImageSrcAttributes(doc);
  for (const anchor of doc.querySelectorAll("a")) {
    const href = (anchor.getAttribute("href") ?? "").trim();
    anchor.removeAttribute("target");
    anchor.removeAttribute("ping");
    if (!href.startsWith("#")) {
      anchor.removeAttribute("href");
    }
  }
  for (const element of doc.querySelectorAll("*")) {
    for (const attr of Array.from(element.attributes)) {
      if (INTERACTIVE_FORBIDDEN_ATTRS.has(attr.name.toLowerCase())) {
        element.removeAttribute(attr.name);
      }
    }
  }
  const head = doc.head || doc.createElement("head");
  if (!doc.head) doc.documentElement.prepend(head);
  const cspMeta = doc.createElement("meta");
  cspMeta.setAttribute("http-equiv", "Content-Security-Policy");
  cspMeta.setAttribute("content", INTERACTIVE_CSP);
  const refMeta = doc.createElement("meta");
  refMeta.setAttribute("name", "referrer");
  refMeta.setAttribute("content", "no-referrer");
  head.prepend(cspMeta, refMeta);
  return `<!doctype html>${doc.documentElement.outerHTML}`;
}
