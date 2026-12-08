"use client";

import type Lenis from "lenis";
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";

import { prefersReducedMotion } from "@/components/motion/tokens";
import { interceptAnchorClicks } from "@/components/providers/smooth-scroll-anchors";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

/** Lenis interpolation per frame: lower is smoother and slower to settle. */
const LENIS_LERP = 0.09;
const MS_PER_SECOND = 1000;
/** GSAP's own lag smoothing (threshold ms, adjusted ms), restored when Lenis stops driving the ticker. */
const GSAP_DEFAULT_LAG_THRESHOLD_MS = 500;
const GSAP_DEFAULT_LAG_ADJUSTED_MS = 33;
const SCROLL_LOCK_ATTRIBUTE = "data-scroll-locked";

export interface ScrollToOptions {
  /** Pixels added to the target position (negative scrolls less far). */
  offset?: number;
  /** Jump without animation. */
  immediate?: boolean;
}

export interface SmoothScrollApi {
  /** Scrolls the page with Lenis when it runs, natively otherwise (reduced motion, before start). */
  scrollTo: (target: HTMLElement | number, options?: ScrollToOptions) => void;
}

interface SmoothScrollHandle {
  lenis: Lenis;
  destroy: () => void;
}

function nativeScrollTo(target: HTMLElement | number, { offset = 0, immediate = false }: ScrollToOptions = {}) {
  const behavior: ScrollBehavior = immediate || prefersReducedMotion() ? "instant" : "smooth";
  if (typeof target !== "number" && offset === 0) {
    target.scrollIntoView({ behavior, block: "start" });
    return;
  }
  const top = typeof target === "number" ? target : target.getBoundingClientRect().top + window.scrollY;
  window.scrollTo({ top: top + offset, behavior });
}

const SmoothScrollContext = createContext<SmoothScrollApi>({ scrollTo: nativeScrollTo });

/** Overlays lock the page with `data-scroll-locked` (useLockBodyScroll); Lenis must pause with it. */
function syncWithScrollLock(lenis: Lenis): () => void {
  const root = document.documentElement;
  const apply = () => (root.hasAttribute(SCROLL_LOCK_ATTRIBUTE) ? lenis.stop() : lenis.start());
  const observer = new MutationObserver(apply);
  observer.observe(root, { attributes: true, attributeFilter: [SCROLL_LOCK_ATTRIBUTE] });
  apply();
  return () => observer.disconnect();
}

/**
 * Lenis driven by the GSAP ticker, with ScrollTrigger updated on every Lenis frame. The libraries are
 * loaded after hydration so they stay out of the first-load bundle of every page.
 */
async function startSmoothScroll(): Promise<SmoothScrollHandle> {
  const [{ default: LenisClass }, { gsap }, { ScrollTrigger }] = await Promise.all([
    import("lenis"),
    import("gsap"),
    import("gsap/ScrollTrigger"),
  ]);
  gsap.registerPlugin(ScrollTrigger);

  const lenis = new LenisClass({ lerp: LENIS_LERP, autoRaf: false, stopInertiaOnNavigate: true, allowNestedScroll: true });
  const stopScrollTriggerSync = lenis.on("scroll", () => ScrollTrigger.update());
  const tick = (timeInSeconds: number) => lenis.raf(timeInSeconds * MS_PER_SECOND);
  gsap.ticker.add(tick);
  // Lenis needs every frame: GSAP's lag smoothing would make the scroll jump after a long task.
  gsap.ticker.lagSmoothing(0);
  const stopAnchors = interceptAnchorClicks(lenis);
  const stopLockSync = syncWithScrollLock(lenis);

  const destroy = () => {
    stopLockSync();
    stopAnchors();
    stopScrollTriggerSync();
    gsap.ticker.remove(tick);
    gsap.ticker.lagSmoothing(GSAP_DEFAULT_LAG_THRESHOLD_MS, GSAP_DEFAULT_LAG_ADJUSTED_MS);
    lenis.destroy();
  };
  return { lenis, destroy };
}

/**
 * Smooth scrolling for the whole site. Off under prefers-reduced-motion (native scrolling, instant
 * jumps). Paused while an overlay locks the page. Same-page `#hash` links animate and move focus.
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);
  const isReducedMotion = useReducedMotion();

  useEffect(() => {
    if (isReducedMotion || prefersReducedMotion()) return;
    let handle: SmoothScrollHandle | null = null;
    let isCancelled = false;

    startSmoothScroll()
      .then((started) => {
        if (isCancelled) {
          started.destroy();
          return;
        }
        handle = started;
        lenisRef.current = started.lenis;
      })
      .catch((error: unknown) => {
        console.error("SmoothScroll: Lenis could not start; the page keeps native scrolling.", error);
      });

    return () => {
      isCancelled = true;
      handle?.destroy();
      lenisRef.current = null;
    };
  }, [isReducedMotion]);

  const api = useMemo<SmoothScrollApi>(
    () => ({
      scrollTo: (target, options = {}) => {
        const lenis = lenisRef.current;
        if (!lenis) {
          nativeScrollTo(target, options);
          return;
        }
        lenis.scrollTo(target, { offset: options.offset, immediate: options.immediate });
      },
    }),
    [],
  );

  return <SmoothScrollContext value={api}>{children}</SmoothScrollContext>;
}

/** Programmatic scrolling that respects Lenis and reduced motion ("back to top", "jump to reviews"). */
export function useSmoothScroll(): SmoothScrollApi {
  return useContext(SmoothScrollContext);
}
