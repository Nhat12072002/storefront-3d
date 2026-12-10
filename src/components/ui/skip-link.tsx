"use client";

import type { ReactNode } from "react";

/**
 * Id of the main landmark, the skip link's target. Kept inside this client module: server code
 * renders <MainLandmark> and never needs the id itself.
 */
const MAIN_CONTENT_ID = "main";

/**
 * First focusable element of every page. Hidden until it receives keyboard focus, then shown as an
 * ink chip in the top-left corner above everything else.
 */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="sr-only ground-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-skip focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xs focus:px-4 focus:text-small focus:font-medium"
    >
      Skip to content
    </a>
  );
}

/**
 * Holds the id only while the landmark is on screen. Next keeps a route group the visitor left
 * (the store while they check out) mounted in a hidden <Activity>, and React detaches the refs of
 * a hidden tree, so the cleanup hands the id back and the visible <main> is the only #main.
 */
function holdMainId(main: HTMLElement | null) {
  if (!main) return;
  main.id = MAIN_CONTENT_ID;
  return () => main.removeAttribute("id");
}

interface MainLandmarkProps {
  className?: string;
  children: ReactNode;
}

/**
 * The document's one <main>, the skip link's target. The route group layouts render it around their
 * pages, and the root not-found renders it for an unknown URL (no layout there). Pages, nested
 * layouts and the error and not-found screens render inside it and never add their own: pages left
 * mounted in a hidden <Activity> would otherwise stack up landmarks sharing one id.
 */
export function MainLandmark({ className, children }: MainLandmarkProps) {
  return (
    <main id={MAIN_CONTENT_ID} ref={holdMainId} className={className}>
      {children}
    </main>
  );
}
