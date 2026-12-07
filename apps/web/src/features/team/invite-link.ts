// Team invitation link (N175): `?invite=<token>` is captured once and removed
// from the address before the first render, like the pairing link. The token
// never stays in the URL, logs, or referrers.
let captured: string | null = null;
let consumed = false;

export function consumeInviteLink(): string | null {
  if (consumed) return captured;
  consumed = true;
  try {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("invite");
    if (!token) return null;
    captured = token;
    const url = new URL(window.location.href);
    url.searchParams.delete("invite");
    window.history.replaceState(null, "", url);
  } catch {
    // A denied location/history API must never block the app.
  }
  return captured;
}
