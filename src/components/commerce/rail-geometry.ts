/**
 * Measurements of a horizontal rail (a scroll-snap track whose children are the slides). Pure DOM
 * reads, no state: ProductRail's hooks call them once per animation frame at most. Client only.
 */

/** A slide counts as visible when no more than this many pixels of it are cut off. */
const VISIBILITY_TOLERANCE_PX = 2;

export interface RailMetrics {
  canGoBack: boolean;
  canGoForward: boolean;
  /** One-based number of the last slide that is fully in view ("04" of "04 / 12"). */
  lastVisible: number;
  /** Zero-based index of the first slide fully in view. */
  firstVisible: number;
  /** Slides that fit in the visible box at once (at least 1). */
  perView: number;
  isScrollable: boolean;
  /** Share of the content that is visible, 0..1, and how far the view has travelled, 0..1. */
  thumb: number;
  progress: number;
}

function slidesOf(track: HTMLElement): HTMLElement[] {
  return Array.from(track.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
}

/** The track's visible box without its inline padding (the page margins the slides peek into). */
function viewBox(track: HTMLElement): { left: number; right: number } {
  const style = getComputedStyle(track);
  const rect = track.getBoundingClientRect();
  return { left: rect.left + parseFloat(style.paddingLeft), right: rect.right - parseFloat(style.paddingRight) };
}

export function measureRail(track: HTMLElement): RailMetrics {
  const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
  const view = viewBox(track);
  const slides = slidesOf(track);
  let firstVisible = -1;
  let lastVisible = 0;
  slides.forEach((slide, index) => {
    const rect = slide.getBoundingClientRect();
    const isInView =
      rect.left >= view.left - VISIBILITY_TOLERANCE_PX && rect.right <= view.right + VISIBILITY_TOLERANCE_PX;
    if (!isInView) return;
    if (firstVisible === -1) firstVisible = index;
    lastVisible = index + 1;
  });
  const visibleCount = firstVisible === -1 ? 1 : lastVisible - firstVisible;
  return {
    canGoBack: track.scrollLeft > VISIBILITY_TOLERANCE_PX,
    canGoForward: track.scrollLeft < maxScroll - VISIBILITY_TOLERANCE_PX,
    lastVisible: Math.max(lastVisible, 1),
    firstVisible: Math.max(firstVisible, 0),
    perView: Math.max(visibleCount, 1),
    isScrollable: maxScroll > VISIBILITY_TOLERANCE_PX,
    thumb: track.scrollWidth > 0 ? Math.min(1, track.clientWidth / track.scrollWidth) : 1,
    progress: maxScroll > 0 ? track.scrollLeft / maxScroll : 0,
  };
}

/** Scroll position that puts `index` at the start of the visible box (the snap position). */
export function scrollLeftForSlide(track: HTMLElement, index: number): number {
  const slides = slidesOf(track);
  const slide = slides[Math.min(Math.max(index, 0), slides.length - 1)];
  if (!slide) return 0;
  const paddingLeft = parseFloat(getComputedStyle(track).paddingLeft);
  return slide.offsetLeft - paddingLeft;
}

/** Index of the slide whose start is nearest to the current scroll position. */
export function nearestSlide(track: HTMLElement): number {
  const slides = slidesOf(track);
  const paddingLeft = parseFloat(getComputedStyle(track).paddingLeft);
  let nearest = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  slides.forEach((slide, index) => {
    const distance = Math.abs(slide.offsetLeft - paddingLeft - track.scrollLeft);
    if (distance < bestDistance) {
      bestDistance = distance;
      nearest = index;
    }
  });
  return nearest;
}
