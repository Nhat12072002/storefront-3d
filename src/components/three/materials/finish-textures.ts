import type { SurfaceFinish } from "@/lib/three/model-descriptor";

import { BRUSHED_NORMAL, BRUSHED_ROUGHNESS, FABRIC_NORMAL, LEATHER_NORMAL, WOOD_COLOR, WOOD_COLOR_MEAN, WOOD_ORM } from "./procedural-textures";
import type { TextureRecipe } from "./texture-recipe";

/**
 * The textures of each surface finish, apart from the rest of its preset (finishes.ts) and free
 * of three.js: the finish materials read them from here, and so do the texture plans that build
 * them ahead of a model (texture-plan.ts), so the two can never disagree.
 */
export interface FinishTextures {
  normalMap?: TextureRecipe;
  ormMap?: TextureRecipe;
  colorMap?: TextureRecipe;
  /** Mean of `colorMap`; the colour is divided by it so the average stays on the swatch. */
  colorMapMean?: number;
}

export const FINISH_TEXTURES: Record<SurfaceFinish, FinishTextures> = {
  matte: {},
  satin: {},
  gloss: {},
  "brushed-metal": { normalMap: BRUSHED_NORMAL, ormMap: BRUSHED_ROUGHNESS },
  "polished-metal": {},
  wood: { colorMap: WOOD_COLOR, colorMapMean: WOOD_COLOR_MEAN, ormMap: WOOD_ORM },
  leather: { normalMap: LEATHER_NORMAL },
  fabric: { normalMap: FABRIC_NORMAL },
};

/** Every texture a material in this finish uses. */
export function finishTextureRecipes(finish: SurfaceFinish): TextureRecipe[] {
  const { colorMap, normalMap, ormMap } = FINISH_TEXTURES[finish];
  return [colorMap, normalMap, ormMap].filter((recipe): recipe is TextureRecipe => recipe !== undefined);
}
