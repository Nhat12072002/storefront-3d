/**
 * Shared rules of every scroll reveal (Reveal, ImageReveal, SplitReveal, CountUp, Annotation,
 * DimensionLine). Client only: call these from effects.
 *
 * The rule that keeps content safe: an element is only ever hidden when it is entirely below the
 * viewport at the moment it mounts. Anything already on screen, the server HTML without JavaScript,
 * visitors who prefer reduced motion and automated browsers (screenshots, e2e) are never hidden, so
 * nothing can get stuck invisible.
 */

import { isMotionStatic } from "@/components/motion/tokens";

/** An element counts as reached once its top passes 90% of the viewport height. */
export const REVEAL_ROOT_MARGIN = "0px 0px -10% 0px";

/** Values of the `data-*` state attribute that the reveal CSS in globals.css keys on. */
export const REVEAL_PENDING = "pending";
export const REVEAL_SHOWN = "shown";

/** True when the element's top edge is at or below the bottom of the viewport. */
export function isBelowViewport(element: Element): boolean {
  return element.getBoundingClientRect().top >= window.innerHeight;
}

/** The one test every reveal runs at mount: may this element be hidden until it is reached? */
export function canDeferReveal(element: Element): boolean {
  return !isMotionStatic() && isBelowViewport(element);
}

/** Calls `onEnter` once, the first time the element scrolls into view. Returns a stop function. */
export function observeFirstEntry(element: Element, onEnter: () => void): () => void {
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      onEnter();
    },
    { rootMargin: REVEAL_ROOT_MARGIN },
  );
  observer.observe(element);
  return () => observer.disconnect();
}
