/**
 * Figures as the drawings print them. Dependency-free, so the proxy (src/proxy.ts, through
 * admin-sections.ts) can number the admin sections without pulling in @/lib/utils and its class
 * merging; everything else may keep importing padFigure from @/lib/utils, which re-exports it.
 */

/** A count or a position as the drawings print it: at least two digits, so 5 becomes "05". */
export function padFigure(value: number): string {
  return String(value).padStart(2, "0");
}
