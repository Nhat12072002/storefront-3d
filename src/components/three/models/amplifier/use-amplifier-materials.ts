"use client";

import { useFrame } from "@react-three/fiber";
import { MeshPhysicalMaterial, MeshStandardMaterial, type Texture } from "three";

import { useDisposable } from "../shared/use-disposable";

/**
 * Materials derived from colourway slots. Like the shared synced materials they copy the slot's
 * colour every frame, so they follow the colourway cross-fade without being rebuilt.
 */

/**
 * The cover is painted a deep shade of the body colour: against it the bare machined front reads
 * as a separate, thicker part (silver front on a graphite cover, black on black).
 */
const COVER_SHADE = 0.3;

/** Folded steel cover painted in the body colour (the front panel is the bare metal). */
export function usePaintedSteel(body: MeshPhysicalMaterial): MeshPhysicalMaterial {
  const material = useDisposable(
    () => new MeshPhysicalMaterial({ name: "painted-steel", metalness: 0.3, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.3 }),
    "painted-steel",
  );
  useFrame(() => {
    material.color.copy(body.color).multiplyScalar(COVER_SHADE);
  });
  return material;
}

/** Light emitted in the detail colour (valve heaters, pilot lamp): dark surface, emissive glow. */
export function useGlowMaterial(detail: MeshPhysicalMaterial, intensity: number): MeshStandardMaterial {
  const material = useDisposable(
    () => new MeshStandardMaterial({ name: "amplifier-glow", color: "#000000", roughness: 0.5, emissiveIntensity: intensity }),
    `amplifier-glow:${intensity}`,
  );
  useFrame(() => {
    material.emissive.copy(detail.color);
  });
  return material;
}

/** Black glass pane whose readout (the texture's light pixels) glows in the detail colour. */
export function useDisplayMaterial(detail: MeshPhysicalMaterial, texture: Texture, intensity: number): MeshPhysicalMaterial {
  const material = useDisposable(
    () =>
      new MeshPhysicalMaterial({
        name: "display-pane",
        color: "#060607",
        roughness: 0.2,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        emissiveMap: texture,
        emissiveIntensity: intensity,
      }),
    `display:${texture.uuid}:${intensity}`,
  );
  useFrame(() => {
    material.emissive.copy(detail.color);
  });
  return material;
}

/** Printed card lit from behind in the detail colour (meter faces, displays). */
export function useBacklitMaterial(detail: MeshPhysicalMaterial, texture: Texture, intensity: number): MeshStandardMaterial {
  const material = useDisposable(
    () => new MeshStandardMaterial({ name: "backlit-card", map: texture, emissiveMap: texture, emissiveIntensity: intensity, roughness: 0.7 }),
    `backlit:${texture.uuid}:${intensity}`,
  );
  useFrame(() => {
    material.emissive.copy(detail.color);
  });
  return material;
}
