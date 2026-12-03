/**
 * §8 (design 4000, brief 4010): Alt+A / Alt+P / Alt+D "none of them fire
 * while focus is inside a text input or dialog".
 *
 * Pure predicate + one DOM classifier, owned by the composer surface. The
 * three window listeners live in App.tsx (ux-strip-01's file this round);
 * they consult `shortcutTargetSuppressed(event.target)` FIRST and treat a
 * suppressed event as a no-op (no preventDefault, no focus steal) so a text
 * chord an IME or a dialog owns is never shadowed.
 */

/** Structural selectors the DOM classifier reads (§8; exported for tests). */
const TEXT_INPUT_SUPPRESSION_SELECTOR =
  "input, textarea, select, [contenteditable='true'], [contenteditable='plaintext-only'], [contenteditable='']";
const DIALOG_SUPPRESSION_SELECTOR = '[role="dialog"]';

/**
 * Classify ONE event target (the focused element) against the §8 rule. Pure
 * structural DOM reads; a non-Element target (window/document/body) is never
 * suppressed. The dialog test uses `closest` so nested dialog content is
 * covered, exactly like the pane's own focus containment.
 */
export function shortcutTargetSuppressed(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (shortcutTargetIsTextInput(target)) return true;
  return target.closest(DIALOG_SUPPRESSION_SELECTOR) !== null;
}

/**
 * The TEXT-ENTRY half of §8 alone. A chord whose OWN target is the open dialog
 * is not "stealing" anything from it (Alt+A re-reveals the approval surface it
 * already owns), so such a handler waives the dialog half — but never the text
 * half: an IME or a text control inside that dialog still owns its keys.
 */
export function shortcutTargetIsTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest(TEXT_INPUT_SUPPRESSION_SELECTOR) !== null;
}
