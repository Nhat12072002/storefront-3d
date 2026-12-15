/**
 * The two products the home page shows in 3D beyond the hero, by product slug and colour key
 * (docs/CATALOG-PLAN.md). One turn turns the TT-1 once: a silhouette unlike the hero's headphones,
 * the most to see from every side, and a platter that can spin at its real speeds. Anatomy takes
 * the Calder Drift apart: round cups and ring yokes, no cable across the drawing, and on sale.
 *
 * Kept as code, not as an admin setting: the rendered stills under public/images/turn and
 * public/images/anatomy are made for exactly these products and colours.
 */
export const SHOWCASE = {
  turn: { slug: "okuri-tt1", colorKey: "walnut" },
  anatomy: { slug: "calder-drift", colorKey: "moss" },
} as const;
