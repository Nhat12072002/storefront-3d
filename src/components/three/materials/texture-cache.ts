import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
  type Texture,
} from "three";

import { takePrimed, warnBuiltOnMainThread } from "./texture-prewarm";
import type { TexturePixels, TextureRecipe } from "./texture-recipe";
import { workerRecipe } from "./texture-registry";

// Older homes of the recipe helpers; the recipes themselves import them from their three-free
// modules, so they can run in the texture worker.
export { heightToNormalData, sampleField } from "./texture-fields";
export type { TextureRecipe } from "./texture-recipe";

/**
 * Procedural textures are generated once per page and shared by every material on every canvas.
 * A model's texture plan has the texture worker build them before the model mounts
 * (texture-prewarm.ts), so here they are usually only wrapped; a recipe nothing prewarmed runs
 * here, on the main thread, as it always did.
 *
 * They are page-lifetime caches on purpose: their GPU copies belong to a renderer and are freed
 * when that canvas unmounts (React Three Fiber disposes the renderer and releases its WebGL
 * context); a canvas mounted later uploads the cached pixels again without regenerating them.
 */

/** Texture filtering anisotropy requested for grain and weave detail (clamped by the GPU). */
const TEXTURE_ANISOTROPY = 8;

const cache = new Map<string, Texture>();

function toDataTexture(recipe: TextureRecipe, { data, width, height }: TexturePixels): DataTexture {
  const texture = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = TEXTURE_ANISOTROPY;
  // Values are authored in linear space (multipliers, normals, roughness), never sRGB.
  texture.colorSpace = NoColorSpace;
  texture.repeat.set(1 / recipe.tileMetres, 1 / recipe.tileMetres);
  texture.name = recipe.key;
  texture.needsUpdate = true;
  return texture;
}

/** Runs a recipe that was not built ahead, in the middle of whatever is mounting the model. */
function buildHere(recipe: TextureRecipe): TexturePixels {
  if (workerRecipe(recipe.key)) warnBuiltOnMainThread(recipe.key);
  return recipe.create();
}

export function getTexture(recipe: TextureRecipe): Texture {
  const cached = cache.get(recipe.key);
  if (cached) return cached;
  const texture = toDataTexture(recipe, takePrimed(recipe.key) ?? buildHere(recipe));
  cache.set(recipe.key, texture);
  return texture;
}
