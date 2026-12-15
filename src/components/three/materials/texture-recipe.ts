/**
 * What a procedural texture is, as types only: the recipe modules, the texture worker and the
 * texture cache share these without importing one another (the cache needs three.js, the worker
 * must not load it).
 */

/** RGBA pixels, 8 bits per channel, row-major: what a recipe makes and the worker transfers. */
export interface TexturePixels {
  data: Uint8Array;
  width: number;
  height: number;
}

export interface TextureRecipe {
  key: string;
  /** Size of one tile in metres; geometry UVs are metres, so repeat = 1 / tile. */
  tileMetres: number;
  create: () => TexturePixels;
}
