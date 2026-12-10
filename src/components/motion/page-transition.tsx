import { ViewTransition, type ReactNode } from "react";

/**
 * Page enter and exit through React view transitions: the old page fades out quickly, the new one
 * fades in while rising 0.75rem (globals.css, `page-exit` / `page-enter`). Wrap the content of each
 * page.tsx in it; a layout never remounts, so a transition there would never fire. Updates within a
 * page (filters, Suspense reveals) do not animate. Reduced motion swaps pages instantly.
 *
 * The page sits inside its layout's <main> (MainLandmark), so the transition gets a plain block of
 * its own: React names every top-level element under a <ViewTransition> separately, and one wrapper
 * keeps the page moving as a single piece.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-enter" exit="page-exit" default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
