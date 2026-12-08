/** Id of the element every page renders as `<main id="main">`; the skip link jumps to it. */
export const MAIN_CONTENT_ID = "main";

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
