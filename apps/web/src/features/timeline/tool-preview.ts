export function toolPreviewPrefix(preview: string): string | null {
  const limit = preview.endsWith("...")
    ? 200
    : preview.endsWith("…")
      ? 2048
      : 0;
  if (!limit) return null;
  const prefix = preview.slice(0, limit === 200 ? -3 : -1);
  // rc.9 agent completion previews use 200 UTF-8 bytes + "..."; the protocol
  // boundary separately caps other producers at 2048 bytes + "…".
  // Recognize those boundaries, not arbitrary prose ending in an ellipsis.
  const encoder = new TextEncoder();
  const bytes = encoder.encode(prefix).length;
  const normalized = prefix.trim();
  return bytes >= limit - 3 &&
    bytes <= limit &&
    encoder.encode(normalized).length >= 80
    ? normalized
    : null;
}
