// Test growth gate rules (scripts/test-growth.mjs): pure logic with no git or
// GitHub access so scripts/test-growth.test.mjs can pin them directly.
//
// shu, 12-01: net test growth on every pull request and merge group must be 0
// or less. Every added test line must be offset by deleting old test lines in
// the same pull request; there is no label bypass or author/line exception.

const ENFORCED_EVENTS = new Set(["pull_request", "merge_group"]);

export function enforcedEvent(eventName) {
  return ENFORCED_EVENTS.has(eventName);
}

/**
 * Evaluate net test-line `growth` for CI `eventName`.
 * Pull requests and merge groups fail on any net growth (> 0) and pass on <= 0.
 * Other events (such as pushes to main or local runs) report only.
 */
export function evaluateGrowth(growth, eventName) {
  const enforced = enforcedEvent(eventName);
  if (growth <= 0) return { ok: true, enforced, note: null };
  if (!enforced) {
    return {
      ok: true,
      enforced: false,
      note: `Not enforced on ${eventName}: reported only.`,
    };
  }
  return { ok: false, enforced: true, note: null };
}

/** Failure message for positive net growth: exact count and same-PR offset. */
export function growthError(growth, grown) {
  const noun = growth === 1 ? "line" : "lines";
  const where = grown.length > 0 ? `, in ${grown.join(", ")}` : "";
  return `This change adds ${growth} test ${noun} on net${where}. Delete at least ${growth} old test ${noun} in the same pull request to offset it (net test growth must be 0 or less; there is no label bypass). Remove duplicated setup or assertions, fold overlapping checks into existing tests, or drop tests no longer on the keep list without weakening key guards, then push again.`;
}
