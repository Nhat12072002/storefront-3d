import { CORK_COLOR, CORK_NORMAL, LAMINATE_EDGE_COLOR } from "./headphone-stand-textures";
import { DIFFUSER_GLOW, DIFFUSER_RIBS } from "./portable-speaker-textures";
import {
  BRUSHED_NORMAL,
  BRUSHED_ROUGHNESS,
  FABRIC_NORMAL,
  GRILLE_COLOR,
  GRILLE_NORMAL,
  GRILLE_ORM,
  KNURL_NORMAL,
  LEATHER_NORMAL,
  WOOD_COLOR,
  WOOD_ORM,
} from "./procedural-textures";
import { CLOTH_COLOR, CLOTH_NORMAL } from "./soundbar-textures";
import type { TextureRecipe } from "./texture-recipe";
import { RECORD_GROOVES_NORMAL, RECORD_GROOVES_ORM, RECORD_LABEL_PRINT } from "./turntable-textures";

/**
 * The recipes the texture worker builds, by key: every recipe of the worker-safe recipe modules
 * (no three.js, no DOM, no React; eslint.config.mjs holds them to it).
 *
 * Recipes that live elsewhere stay on the main thread: the amplifier's meter faces draw on a DOM
 * canvas, which a worker does not have. The texture cache only warns about a main-thread build
 * for the recipes listed here, the ones a texture plan should have prewarmed.
 */
const RECIPES: readonly TextureRecipe[] = [
  LEATHER_NORMAL,
  FABRIC_NORMAL,
  BRUSHED_ROUGHNESS,
  BRUSHED_NORMAL,
  KNURL_NORMAL,
  WOOD_COLOR,
  WOOD_ORM,
  GRILLE_COLOR,
  GRILLE_ORM,
  GRILLE_NORMAL,
  RECORD_GROOVES_ORM,
  RECORD_GROOVES_NORMAL,
  RECORD_LABEL_PRINT,
  LAMINATE_EDGE_COLOR,
  CORK_COLOR,
  CORK_NORMAL,
  CLOTH_COLOR,
  CLOTH_NORMAL,
  DIFFUSER_RIBS,
  DIFFUSER_GLOW,
];

export const WORKER_RECIPES: Readonly<Record<string, TextureRecipe>> = Object.fromEntries(RECIPES.map((recipe) => [recipe.key, recipe]));

/** The registered recipe for `key`, or null (never an inherited property such as "constructor"). */
export function workerRecipe(key: string): TextureRecipe | null {
  return Object.hasOwn(WORKER_RECIPES, key) ? WORKER_RECIPES[key] : null;
}
