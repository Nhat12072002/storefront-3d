"use client";

import { useFrame } from "@react-three/fiber";
import { MeshPhysicalMaterial, MeshStandardMaterial, type Material } from "three";

import { useDisposable } from "./use-disposable";

/**
 * Materials derived from a colourway slot. They copy the slot's colour every frame, so they follow
 * the colourway cross-fade of useColorwayMaterials without being rebuilt.
 */

const LED_EMISSIVE_INTENSITY = 2.2;

/** Status light that glows in the detail colour. */
export function useLedMaterial(detail: MeshPhysicalMaterial): Material {
  const material = useDisposable(() => new MeshStandardMaterial({ name: "led", emissiveIntensity: LED_EMISSIVE_INTENSITY, roughness: 0.3 }), "led");
  useFrame(() => {
    material.color.copy(detail.color);
    material.emissive.copy(detail.color);
  });
  return material;
}

/** Soft silicone (ear tips, ear hooks) in the colour of the soft slot. */
export function useSiliconeMaterial(soft: MeshPhysicalMaterial): MeshPhysicalMaterial {
  const material = useDisposable(
    () => new MeshPhysicalMaterial({ name: "silicone", roughness: 0.46, sheen: 0.35, sheenRoughness: 0.5, specularIntensity: 0.7 }),
    "silicone",
  );
  useFrame(() => {
    material.color.copy(soft.color);
    material.sheenColor.copy(soft.color).lerp(material.sheenColor.set(1, 1, 1), 0.35);
  });
  return material;
}
