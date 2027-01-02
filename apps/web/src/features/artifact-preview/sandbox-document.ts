const STATIC_FALLBACK_CSS =
  '.tab-panel,[role="tabpanel"]{display:block!important}svg{max-width:100%;height:auto}';

/**
 * The frame inherits the application's strict CSP. This second policy keeps
 * untrusted documents offline even if the host policy changes later. Scripts
 * are disabled by the iframe's empty sandbox token list while sanitized inline
 * styles render reports, tables, cards, and SVG themes accurately.
 */
export function sandboxDocument(source: string, styles?: string): string {
  const cleanStyles = styles?.trim();
  const styleBlock = cleanStyles
    ? `<style>${cleanStyles}\n${STATIC_FALLBACK_CSS}</style>`
    : `<style>body{margin:16px;font:14px/1.6 system-ui,-apple-system,sans-serif;color:#111;background:#fff}${STATIC_FALLBACK_CSS}</style>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'none'; connect-src 'none'; font-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">${styleBlock}</head><body>${source}</body></html>`;
}
