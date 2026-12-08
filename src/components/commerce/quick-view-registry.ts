/**
 * Whether a QuickView dialog is mounted on the current page. "Choose options" on a card is a real
 * link to the product page; it only opens the quick view instead when one is there to open, so the
 * control never does nothing on a page that has no QuickView. Client only.
 */
let mountedQuickViews = 0;

/** Called by QuickView on mount; returns the matching unregister for its cleanup. */
export function registerQuickView(): () => void {
  mountedQuickViews += 1;
  return () => {
    mountedQuickViews -= 1;
  };
}

export function isQuickViewAvailable(): boolean {
  return mountedQuickViews > 0;
}
