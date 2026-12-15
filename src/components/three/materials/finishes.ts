import { Color, MeshPhysicalMaterial, type Texture } from "three";

import type { SurfaceFinish } from "@/lib/three/model-descriptor";

import { FINISH_TEXTURES, type FinishTextures } from "./finish-textures";
import { WOOD_ORM } from "./procedural-textures";
import { getTexture } from "./texture-cache";
import type { TextureRecipe } from "./texture-recipe";

/**
 * One physically based material per SurfaceFinish.
 *
 * Colour fidelity: swatch hexes are sRGB; `Color.set()` converts them to the linear working space,
 * the renderer uses NeutralToneMapping (Khronos PBR Neutral, which leaves base colours under
 * neutral light almost untouched) and outputs sRGB. Dielectric finishes therefore show the swatch
 * on surfaces facing the key light. Metals show their colour through reflections, so dark metal
 * accents are treated as anodised coatings (partly dielectric) to keep their hue readable.
 */

export interface FinishScalars {
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenRoughness: number;
  anisotropy: number;
  specularIntensity: number;
  normalScale: number;
}

/** A finish's scalars and its textures (finish-textures.ts, shared with the texture plans). */
interface FinishPreset extends FinishScalars, FinishTextures {
  /** Mix of the sheen colour towards white (fabric fibres catch light paler than their dye). */
  sheenTint: number;
  /** Highlight stretch direction relative to the UV u axis (radians). */
  anisotropyRotation: number;
}

const BASE: FinishScalars = {
  metalness: 0,
  roughness: 0.5,
  clearcoat: 0,
  clearcoatRoughness: 0.1,
  sheen: 0,
  sheenRoughness: 0.5,
  anisotropy: 0,
  specularIntensity: 1,
  normalScale: 1,
};

const FINISH_PRESETS: Record<SurfaceFinish, FinishPreset> = {
  matte: { ...BASE, roughness: 0.66, specularIntensity: 0.9, sheenTint: 0, anisotropyRotation: 0 },
  satin: { ...BASE, roughness: 0.42, clearcoat: 0.12, clearcoatRoughness: 0.3, sheenTint: 0, anisotropyRotation: 0 },
  // Lacquer: the clear coat carries the mirror reflection; the pigment layer under it is diffuse.
  gloss: { ...BASE, roughness: 0.32, specularIntensity: 0.35, clearcoat: 1, clearcoatRoughness: 0.04, sheenTint: 0, anisotropyRotation: 0 },
  "brushed-metal": {
    ...BASE,
    metalness: 1,
    roughness: 0.34,
    anisotropy: 0.75,
    normalScale: 0.25,
    ...FINISH_TEXTURES["brushed-metal"],
    sheenTint: 0,
    anisotropyRotation: Math.PI / 2,
  },
  "polished-metal": { ...BASE, metalness: 1, roughness: 0.1, sheenTint: 0, anisotropyRotation: 0 },
  wood: {
    ...BASE,
    roughness: 0.58,
    clearcoat: 0.32,
    clearcoatRoughness: 0.28,
    ...FINISH_TEXTURES.wood,
    sheenTint: 0,
    anisotropyRotation: 0,
  },
  leather: {
    ...BASE,
    roughness: 0.52,
    sheen: 0.35,
    sheenRoughness: 0.42,
    specularIntensity: 0.8,
    normalScale: 0.55,
    ...FINISH_TEXTURES.leather,
    sheenTint: 0.3,
    anisotropyRotation: 0,
  },
  fabric: {
    ...BASE,
    roughness: 0.9,
    sheen: 1,
    sheenRoughness: 0.55,
    specularIntensity: 0.5,
    normalScale: 0.9,
    ...FINISH_TEXTURES.fabric,
    sheenTint: 0.28,
    anisotropyRotation: 0,
  },
};

/** Linear luminance below which a metal finish reads as a dark anodised coating. */
const DARK_METAL_LUMINANCE = 0.06;
const WHITE = new Color(1, 1, 1);

function luminance(color: Color): number {
  return color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722;
}

/** Scalars for a finish in a given colour (dark metals get a partly dielectric coating). */
export function finishScalars(finish: SurfaceFinish, color: Color): FinishScalars {
  const preset = FINISH_PRESETS[finish];
  const scalars: FinishScalars = { ...preset };
  if (preset.metalness > 0.5 && luminance(color) < DARK_METAL_LUMINANCE) {
    scalars.metalness = 0.55;
    scalars.roughness = Math.max(preset.roughness, 0.3);
    scalars.clearcoat = 0.4;
    scalars.clearcoatRoughness = 0.2;
  }
  return scalars;
}

/** Linear target colour of a finish (compensates the mean of a colour map). */
export function finishColor(finish: SurfaceFinish, hex: string): Color {
  const color = new Color(hex);
  const mean = FINISH_PRESETS[finish].colorMapMean;
  if (mean) color.multiplyScalar(1 / mean);
  return color;
}

export function finishSheenColor(finish: SurfaceFinish, color: Color): Color {
  return color.clone().lerp(WHITE, FINISH_PRESETS[finish].sheenTint);
}

export function applyScalars(material: MeshPhysicalMaterial, scalars: FinishScalars): void {
  material.metalness = scalars.metalness;
  material.roughness = scalars.roughness;
  material.clearcoat = scalars.clearcoat;
  material.clearcoatRoughness = scalars.clearcoatRoughness;
  material.sheen = scalars.sheen;
  material.sheenRoughness = scalars.sheenRoughness;
  material.anisotropy = scalars.anisotropy;
  material.specularIntensity = scalars.specularIntensity;
  material.normalScale.set(scalars.normalScale, scalars.normalScale);
}

function textureFor(recipe: TextureRecipe | undefined): Texture | null {
  return recipe ? getTexture(recipe) : null;
}

/** Points the material at the finish's textures; returns true when the shader must recompile. */
export function applyFinishTextures(material: MeshPhysicalMaterial, finish: SurfaceFinish): boolean {
  const preset = FINISH_PRESETS[finish];
  const before = [material.map, material.normalMap, material.roughnessMap].map(Boolean).join();
  material.map = textureFor(preset.colorMap);
  material.normalMap = textureFor(preset.normalMap);
  const orm = textureFor(preset.ormMap);
  material.roughnessMap = orm;
  material.metalnessMap = preset.ormMap && preset.ormMap.key !== WOOD_ORM.key ? orm : null;
  material.anisotropyRotation = preset.anisotropyRotation;
  const after = [material.map, material.normalMap, material.roughnessMap].map(Boolean).join();
  return before !== after;
}

/** Creates a material for a finish and colour. Release it with `disposeFinishMaterial`. */
export function createFinishMaterial(finish: SurfaceFinish, hex: string, name: string): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({ name });
  const color = finishColor(finish, hex);
  material.color.copy(color);
  material.sheenColor.copy(finishSheenColor(finish, color));
  applyScalars(material, finishScalars(finish, color));
  applyFinishTextures(material, finish);
  material.userData.finish = finish;
  return material;
}

/** Frees the material's GPU program; its textures are shared page-lifetime caches. */
export function disposeFinishMaterial(material: MeshPhysicalMaterial): void {
  material.dispose();
}
