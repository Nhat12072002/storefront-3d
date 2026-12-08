import type Lenis from "lenis";

/** Seconds for an in-page anchor jump: long enough to read as a move, short enough to feel direct. */
const ANCHOR_SCROLL_DURATION = 1.1;

const NATIVELY_FOCUSABLE = "a[href], button, input, select, textarea, summary, [contenteditable='true']";

function isModifiedClick(event: MouseEvent): boolean {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

/** The element a same-document `#hash` link points to, or null for every other click. */
function findSamePageTarget(event: MouseEvent): HTMLElement | null {
  if (event.defaultPrevented || isModifiedClick(event)) return null;
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.hasAttribute("download")) {
    return null;
  }
  const url = new URL(anchor.href);
  const here = window.location;
  const isSameDocument = url.origin === here.origin && url.pathname === here.pathname && url.search === here.search;
  if (!url.hash || !isSameDocument) return null;
  return document.getElementById(decodeURIComponent(url.hash.slice(1)));
}

/**
 * Moves keyboard focus to the element a link jumped to, as the browser does for a native jump, so
 * the next Tab continues from there. Non-focusable targets get tabindex="-1"; globals.css hides the
 * ring on them (`[data-focus-target]`).
 */
export function focusScrollTarget(target: HTMLElement): void {
  if (!target.hasAttribute("tabindex") && !target.matches(NATIVELY_FOCUSABLE)) {
    target.setAttribute("tabindex", "-1");
    target.setAttribute("data-focus-target", "");
  }
  target.focus({ preventScroll: true });
}

/**
 * Lets Lenis animate same-page `#hash` links (the skip link, "jump to reviews"). Registered in the
 * capture phase so it runs before next/link, which then sees `defaultPrevented` and stays out.
 * Lenis honours `scroll-margin-top` on the target and `scroll-padding-top` on <html>.
 */
export function interceptAnchorClicks(lenis: Lenis): () => void {
  const handleClick = (event: MouseEvent) => {
    const target = findSamePageTarget(event);
    if (!target) return;
    event.preventDefault();
    focusScrollTarget(target);
    lenis.scrollTo(target, { duration: ANCHOR_SCROLL_DURATION });
  };
  document.addEventListener("click", handleClick, true);
  return () => document.removeEventListener("click", handleClick, true);
}
