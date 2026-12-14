/**
 * Where the keyboard focus goes after a Server Action has re-rendered a page. The control that held
 * it may be gone by then (its row moved, left the page or was deleted; "Disable" became "Enable"), and
 * a dialog that closes hands the focus back to its trigger, which may be gone too. So the move waits
 * until the page has settled: no dialog open any more, and the caller's own condition met.
 *
 * The same helper as src/components/admin/engagement/focus-after-change.ts, which moves here once
 * that area imports it from the kit.
 */

/** Long enough for a slow re-render in development; after that the focus is left where it is. */
const SETTLE_LIMIT_MS = 4000;

export interface FocusWhenSettledOptions {
  /** Extra condition, for example "the deleted row has left the page". Default: settled at once. */
  isSettled?: () => boolean;
  /** Move only when the focus was lost on the way (on <body>, or on a node that left the page). */
  onlyIfLost?: boolean;
}

function isFocusLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected;
}

/** Focus what `pickTarget` returns once the page has settled. Runs in the browser only. */
export function focusWhenSettled(
  pickTarget: () => HTMLElement | null | undefined,
  { isSettled = () => true, onlyIfLost = false }: FocusWhenSettledOptions = {},
): void {
  const startedAt = performance.now();
  const step = () => {
    const isDialogOpen = document.querySelector("dialog[open]") !== null;
    if (!isDialogOpen && isSettled()) {
      if (!onlyIfLost || isFocusLost()) pickTarget()?.focus();
      return;
    }
    if (performance.now() - startedAt < SETTLE_LIMIT_MS) window.requestAnimationFrame(step);
  };
  window.requestAnimationFrame(step);
}
