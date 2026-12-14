/**
 * The classes that switch One turn to its resting layout, decided by CSS at first paint: under
 * `motion-still` (reduced motion from the OS or the store's appearance, or no scripting), on
 * short viewports, where a pinned frame would not fit (landscape phones; from lg, where the text
 * column stands beside the stage, windows under 38rem tall), and inside
 * `[data-turn-rest]` on the track (set when there is nothing to turn: no live model and no
 * still). Each entry lists every condition in full, as literal class names, so Tailwind finds them
 * in the source. The scroll driver checks the same short-viewport query (SHORT_VIEWPORT_QUERY) to
 * stay off there.
 */

export const SHORT_VIEWPORT_QUERY = "(max-height: 34rem), (min-width: 64rem) and (max-height: 38rem)";

export const STILL = {
  /** The track loses its scroll length and takes the section rhythm instead. */
  track:
    "motion-still:h-auto motion-still:py-section [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:h-auto [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:py-section data-[turn-rest]:h-auto data-[turn-rest]:py-section",
  /** The frame stops pinning and grows with its content. */
  frame:
    "motion-still:static motion-still:h-auto motion-still:pt-0 [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:static [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:h-auto [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:pt-0 in-data-[turn-rest]:static in-data-[turn-rest]:h-auto in-data-[turn-rest]:pt-0",
  /** Parts of the moving layout only: dial, stage, ruler, skip link, platter. */
  hidden: "motion-still:hidden [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:hidden in-data-[turn-rest]:hidden",
  /** Parts of the resting layout only (start hidden). */
  block: "motion-still:block [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:block in-data-[turn-rest]:block",
  grid: "motion-still:grid [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:grid in-data-[turn-rest]:grid",
  /** Important: it must beat the pinned layout's compaction (phones, short screens) in any order. */
  flex: "motion-still:flex! [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:flex! in-data-[turn-rest]:flex!",
  /** A chapter in the resting list: in the flow and reachable, never stacked in one cell. */
  chapterItem:
    "motion-still:pointer-events-auto motion-still:[grid-area:auto] [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:pointer-events-auto [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:[grid-area:auto] in-data-[turn-rest]:pointer-events-auto in-data-[turn-rest]:[grid-area:auto]",
  /** A line of a chapter in the resting list: fully shown, never faded or offset. */
  chapterLine:
    "motion-still:translate-y-0 motion-still:opacity-100 [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:translate-y-0 [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:opacity-100 in-data-[turn-rest]:translate-y-0 in-data-[turn-rest]:opacity-100",
  /** The chapters' list: one stacked cell while pinned, a list at rest. */
  chapters: "motion-still:gap-y-10 [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:gap-y-10 in-data-[turn-rest]:gap-y-10",
  /** The frame's container: grows with its content at rest instead of filling the viewport. */
  content: "motion-still:flex-none [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:flex-none in-data-[turn-rest]:flex-none",
  /**
   * The frame's content: a flow at rest instead of a viewport-filling column, in the section's
   * rhythm (important, over the pinned layout's spacing for short laptop screens).
   */
  body:
    "motion-still:mt-10! motion-still:flex-none motion-still:gap-y-12! [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:mt-10! [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:flex-none [@media(max-height:34rem),(min-width:64rem)_and_(max-height:38rem)]:gap-y-12! in-data-[turn-rest]:mt-10! in-data-[turn-rest]:flex-none in-data-[turn-rest]:gap-y-12!",
} as const;
