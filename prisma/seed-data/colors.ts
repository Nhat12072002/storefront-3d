/**
 * Colour table from docs/CATALOG-PLAN.md. One key carries one name and one swatch everywhere:
 * variants, filters, image file names and 3D colourways. `skuCode` is the colour segment of a SKU.
 */
export const COLORS = {
  graphite: { name: "Graphite", hex: "#2e2e30", skuCode: "GRA" },
  stone: { name: "Stone", hex: "#cfcdc6", skuCode: "STO" },
  blueprint: { name: "Blueprint", hex: "#2456d6", skuCode: "BLP" },
  sand: { name: "Sand", hex: "#c9b79c", skuCode: "SND" },
  black: { name: "Black", hex: "#141414", skuCode: "BLK" },
  white: { name: "White", hex: "#f2f1ed", skuCode: "WHT" },
  moss: { name: "Moss", hex: "#5d6b4f", skuCode: "MOS" },
  clay: { name: "Clay", hex: "#b5654a", skuCode: "CLY" },
  ink: { name: "Ink", hex: "#1f2a44", skuCode: "INK" },
  bone: { name: "Bone", hex: "#e6dfd1", skuCode: "BON" },
  rust: { name: "Rust", hex: "#9a4a2f", skuCode: "RST" },
  walnut: { name: "Walnut", hex: "#6b4a33", skuCode: "WAL" },
  ebony: { name: "Ebony", hex: "#2a211c", skuCode: "EBN" },
  silver: { name: "Silver", hex: "#b9bbbe", skuCode: "SLV" },
  champagne: { name: "Champagne", hex: "#c8b48a", skuCode: "CHP" },
  aluminium: { name: "Aluminium", hex: "#a9acb0", skuCode: "ALU" },
} as const;

export type ColorKey = keyof typeof COLORS;
