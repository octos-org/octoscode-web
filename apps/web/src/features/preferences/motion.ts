export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

type MediaQueryTarget = {
  matchMedia?: (query: string) => { readonly matches: boolean };
};
type RootAttributeReader = Pick<Element, "getAttribute">;

/** Reads the operating system / browser reduced-motion preference safely. */
export function systemPrefersReducedMotion(
  target: MediaQueryTarget | null = typeof window === "undefined"
    ? null
    : window,
): boolean {
  try {
    return (
      typeof target?.matchMedia === "function" &&
      target.matchMedia(REDUCED_MOTION_QUERY).matches
    );
  } catch {
    return false;
  }
}

/**
 * Effective reduced-motion state: true when the in-app override is active or
 * when the system prefers reduced motion. Use for scripted smooth scrolling
 * and any imperative animation decisions.
 */
export function prefersReducedMotion(
  root: RootAttributeReader | null = typeof document === "undefined"
    ? null
    : document.documentElement,
  target: MediaQueryTarget | null = typeof window === "undefined"
    ? null
    : window,
): boolean {
  if (root?.getAttribute("data-reduced-motion") === "true") return true;
  if (root?.getAttribute("data-motion") === "reduce") return true;
  return systemPrefersReducedMotion(target);
}
