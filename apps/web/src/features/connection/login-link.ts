// One-time login link (T-1287): `?login=<token>` is captured once and removed
// from the address before the first render, like the invitation link.
let captured: string | null = null;
let consumed = false;

export function clearLoginLink(): void {
  captured = null;
}

export function consumeLoginLink(): string | null {
  if (consumed) return captured;
  consumed = true;
  try {
    if (typeof window === "undefined") return null;
    const url = new URL(window.location.href);
    captured = url.searchParams.get("login");
    if (!captured) return null;
    url.searchParams.delete("login");
    window.history.replaceState(null, "", url);
  } catch {
    // A denied location/history API must never block the app.
  }
  return captured;
}
