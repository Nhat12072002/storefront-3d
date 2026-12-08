/**
 * Every authored product, in the order of docs/CATALOG-PLAN.md (category by category, then the order
 * of each table). The seed, the procedural 3D models and the image renderer all read this list.
 */
import { ACCESSORIES } from "./accessories";
import { EARBUDS } from "./earbuds";
import { HEADPHONES } from "./headphones";
import { HIFI } from "./hifi";
import { SPEAKERS } from "./speakers";
import type { SeedProduct } from "./types";

export type { SeedProduct } from "./types";

export const SEED_PRODUCTS: readonly SeedProduct[] = [
  ...HEADPHONES,
  ...EARBUDS,
  ...SPEAKERS,
  ...HIFI,
  ...ACCESSORIES,
];
