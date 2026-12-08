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

/**
 * Procedural textures are generated once per page (tens of milliseconds each) and shared by every
 * material on every canvas. They are page-lifetime caches on purpose: their GPU copies belong to
 * a renderer and are freed when that canvas unmounts (React Three Fiber disposes the renderer and
 * releases its WebGL context); a canvas mounted later uploads the cached pixels again without
 * regenerating them.
 */

/** Texture filtering anisotropy requested for grain and weave detail (clamped by the GPU). */
const TEXTURE_ANISOTROPY = 8;

const cache = new Map<string, Texture>();

export interface TextureRecipe {
  key: string;
  /** Size of one tile in metres; geometry UVs are metres, so repeat = 1 / tile. */
  tileMetres: number;
  create: () => { data: Uint8Array; width: number; height: number };
}

function toDataTexture(recipe: TextureRecipe): DataTexture {
  const { data, width, height } = recipe.create();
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

export function getTexture(recipe: TextureRecipe): Texture {
  const cached = cache.get(recipe.key);
  if (cached) return cached;
  const texture = toDataTexture(recipe);
  cache.set(recipe.key, texture);
  return texture;
}

/** Encodes a height field (values ~0..1, row-major, tiling) as a tangent-space normal map. */
export function heightToNormalData(height: Float32Array, width: number, rows: number, strength: number): Uint8Array {
  const data = new Uint8Array(width * rows * 4);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const left = height[y * width + ((x - 1 + width) % width)];
      const right = height[y * width + ((x + 1) % width)];
      const down = height[((y - 1 + rows) % rows) * width + x];
      const up = height[((y + 1) % rows) * width + x];
      const nx = -(right - left) * strength;
      const ny = -(up - down) * strength;
      const length = Math.hypot(nx, ny, 1);
      const offset = (y * width + x) * 4;
      data[offset] = Math.round(((nx / length) * 0.5 + 0.5) * 255);
      data[offset + 1] = Math.round(((ny / length) * 0.5 + 0.5) * 255);
      data[offset + 2] = Math.round(((1 / length) * 0.5 + 0.5) * 255);
      data[offset + 3] = 255;
    }
  }
  return data;
}

/** Fills a height field by calling `sample(u, v)` with u, v ∈ [0, 1). */
export function sampleField(width: number, rows: number, sample: (u: number, v: number) => number): Float32Array {
  const field = new Float32Array(width * rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < width; x += 1) field[y * width + x] = sample(x / width, y / rows);
  }
  return field;
}
