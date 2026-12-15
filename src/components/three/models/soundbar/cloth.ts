"use client";

import { useFrame } from "@react-three/fiber";
import { MeshPhysicalMaterial } from "three";

import { CLOTH_COLOR, CLOTH_COLOR_MEAN, CLOTH_NORMAL } from "../../materials/soundbar-textures";
import { getTexture } from "../../materials/texture-cache";
import { useDisposable } from "../shared/use-disposable";

/**
 * Wool-blend speaker cloth on the soundbar's wrap. Its weave and melange are texture recipes in
 * materials/soundbar-textures.ts, where the texture worker can build them ahead of the model.
 */
const NORMAL_SCALE = 0.9;
/** Wool reads a touch rougher than the nylon of the fabric preset, with the same soft sheen. */
const CLOTH_FINISH = { roughness: 0.92, sheen: 1, sheenRoughness: 0.55, specularIntensity: 0.5 } as const;

/**
 * The cloth in the colour of the soft slot. It copies the slot's colours every frame, so it follows
 * the colourway cross-fade of useColorwayMaterials without being rebuilt.
 */
export function useClothMaterial(soft: MeshPhysicalMaterial): MeshPhysicalMaterial {
  const material = useDisposable(() => {
    const cloth = new MeshPhysicalMaterial({ name: "soundbar-cloth", ...CLOTH_FINISH });
    cloth.map = getTexture(CLOTH_COLOR);
    cloth.normalMap = getTexture(CLOTH_NORMAL);
    cloth.normalScale.set(NORMAL_SCALE, NORMAL_SCALE);
    return cloth;
  }, "soundbar-cloth");
  useFrame(() => {
    material.color.copy(soft.color).multiplyScalar(1 / CLOTH_COLOR_MEAN);
    material.sheenColor.copy(soft.sheenColor);
  });
  return material;
}
