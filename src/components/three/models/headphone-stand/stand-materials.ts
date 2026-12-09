"use client";

import { useFrame } from "@react-three/fiber";
import { MeshPhysicalMaterial } from "three";

import { CORK_COLOR, CORK_COLOR_MEAN, CORK_NORMAL, LAMINATE_EDGE_COLOR, LAMINATE_EDGE_MEAN } from "../../materials/headphone-stand-textures";
import { WOOD_COLOR_MEAN, WOOD_ORM } from "../../materials/procedural-textures";
import { getTexture } from "../../materials/texture-cache";
import { useDisposable } from "../shared/use-disposable";

/**
 * Materials of the stands that derive from a colourway slot. Like the shared synced materials they
 * copy the slot's colour every frame, so they follow the colourway cross-fade without rebuilding.
 */

/** Oiled finish of the laminate edge: the same sheen as the veneer faces. */
const LAMINATE_FINISH = { roughness: 0.6, clearcoat: 0.32, clearcoatRoughness: 0.28 } as const;
/** The wood material's colour is the swatch divided by its texture mean; rescale to this texture's mean. */
const LAMINATE_COLOR_SCALE = WOOD_COLOR_MEAN / LAMINATE_EDGE_MEAN;
const CORK_NORMAL_SCALE = 0.7;
const CORK_ROUGHNESS = 0.88;

/** Edge of a bent walnut lamination: veneer plies and glue lines, in the body's wood colour. */
export function useLaminateEdgeMaterial(body: MeshPhysicalMaterial): MeshPhysicalMaterial {
  const material = useDisposable(() => {
    const created = new MeshPhysicalMaterial({ name: "laminate-edge", ...LAMINATE_FINISH });
    created.map = getTexture(LAMINATE_EDGE_COLOR);
    created.roughnessMap = getTexture(WOOD_ORM);
    return created;
  }, "laminate-edge");
  useFrame(() => {
    material.color.copy(body.color).multiplyScalar(LAMINATE_COLOR_SCALE);
  });
  return material;
}

/** Agglomerated cork sheet in the accent colour (pads under the stand bases). */
export function useCorkMaterial(accent: MeshPhysicalMaterial): MeshPhysicalMaterial {
  const material = useDisposable(() => {
    const created = new MeshPhysicalMaterial({ name: "cork", roughness: CORK_ROUGHNESS, specularIntensity: 0.6 });
    created.map = getTexture(CORK_COLOR);
    created.normalMap = getTexture(CORK_NORMAL);
    created.normalScale.set(CORK_NORMAL_SCALE, CORK_NORMAL_SCALE);
    return created;
  }, "cork");
  useFrame(() => {
    material.color.copy(accent.color).multiplyScalar(1 / CORK_COLOR_MEAN);
  });
  return material;
}
