/**
 * lucide-react is the only icon set. Icons are drawn with a 1.5 stroke (lucide's default 2 is too
 * heavy next to hairlines and light display type) and are decorative: the control around them
 * carries the accessible name.
 *
 *   <ArrowRight {...ICON_PROPS} className="size-4" />
 */
export const ICON_STROKE_WIDTH = 1.5;

export const ICON_PROPS = {
  strokeWidth: ICON_STROKE_WIDTH,
  "aria-hidden": true,
  focusable: false,
} as const;
