"use client";

import { useFrame } from "@react-three/fiber";
import { MeshPhysicalMaterial, MeshStandardMaterial } from "three";

import { GRILLE_COLOR, GRILLE_NORMAL, GRILLE_ORM } from "../../materials/procedural-textures";
import { getTexture } from "../../materials/texture-cache";
import { useDisposable } from "../shared/use-disposable";
import { DIFFUSER_GLOW as DIFFUSER_GLOW_MAP, DIFFUSER_RIBS } from "./textures";

/**
 * Materials of the portable speakers that follow a colourway slot. Like the shared synced
 * materials they copy the slot's colour every frame, so they take part in the colourway
 * cross-fade without being rebuilt.
 */

/** Powder coat over perforated metal: satin, a little rougher than the shell around it. */
const PERFORATED_ROUGHNESS = 0.62;
const PERFORATED_NORMAL_SCALE = 0.55;

/**
 * Perforated grille (steel or aluminium) powder-coated in the colour of a slot. The holes come from
 * the shared grille texture; the coat is dielectric, so a dark moss or ink grille keeps its hue
 * instead of turning into a black mirror the way a metal would.
 */
export function usePerforatedMaterial(source: MeshPhysicalMaterial, name: string): MeshPhysicalMaterial {
  const material = useDisposable(() => {
    const perforated = new MeshPhysicalMaterial({ name, metalness: 0, roughness: PERFORATED_ROUGHNESS, specularIntensity: 0.8 });
    perforated.map = getTexture(GRILLE_COLOR);
    // The ORM texture's blue channel marks metal; with metalness 0 it scales nothing, the green
    // channel still roughens the holes.
    perforated.roughnessMap = getTexture(GRILLE_ORM);
    perforated.normalMap = getTexture(GRILLE_NORMAL);
    perforated.normalScale.set(PERFORATED_NORMAL_SCALE, PERFORATED_NORMAL_SCALE);
    return perforated;
  }, `perforated:${name}`);
  useFrame(() => {
    material.color.copy(source.color);
  });
  return material;
}

/** Frosted polycarbonate lit from inside: bright enough to read as a lamp, not as a white plastic. */
const DIFFUSER_GLOW = 1.55;
const DIFFUSER_BASE = "#9c968c";
const DIFFUSER_RIB_SCALE = 0.45;

/**
 * Light diffuser of the lantern, glowing in the detail colour (the warm LED ring behind it). The
 * glow fades down the diffuser away from the ring, and moulded flutes break it into fine highlights.
 */
export function useDiffuserMaterial(detail: MeshPhysicalMaterial): MeshPhysicalMaterial {
  const material = useDisposable(() => {
    const diffuser = new MeshPhysicalMaterial({
      name: "diffuser",
      color: DIFFUSER_BASE,
      roughness: 0.38,
      clearcoat: 0.6,
      clearcoatRoughness: 0.18,
      emissiveIntensity: DIFFUSER_GLOW,
    });
    diffuser.emissiveMap = getTexture(DIFFUSER_GLOW_MAP);
    diffuser.normalMap = getTexture(DIFFUSER_RIBS);
    diffuser.normalScale.set(DIFFUSER_RIB_SCALE, DIFFUSER_RIB_SCALE);
    return diffuser;
  }, "diffuser");
  useFrame(() => {
    material.emissive.copy(detail.color);
  });
  return material;
}

/** Black glass over a display: a deep tint under a mirror-smooth coat that carries the reflections. */
const DISPLAY_GLASS = "#060709";

export function useDisplayGlassMaterial(): MeshPhysicalMaterial {
  return useDisposable(
    () =>
      new MeshPhysicalMaterial({
        name: "display-glass",
        color: DISPLAY_GLASS,
        roughness: 0.2,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        specularIntensity: 0.6,
      }),
    "display-glass",
  );
}

/** Lit display segments: dimmer than a status LED, so the digits read without blooming into blobs. */
const SEGMENT_GLOW = 1.25;
const SEGMENT_BASE_SHARE = 0.2;

export function useSegmentMaterial(detail: MeshPhysicalMaterial): MeshStandardMaterial {
  const material = useDisposable(() => new MeshStandardMaterial({ name: "display-segments", roughness: 0.5, emissiveIntensity: SEGMENT_GLOW }), "display-segments");
  useFrame(() => {
    material.color.copy(detail.color).multiplyScalar(SEGMENT_BASE_SHARE);
    material.emissive.copy(detail.color);
  });
  return material;
}
