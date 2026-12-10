"use client";

import { useFrame } from "@react-three/fiber";
import type { Material, MeshPhysicalMaterial } from "three";

import { applyScalars, createFinishMaterial, finishScalars } from "../../materials/finishes";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { useDisposable } from "../shared/use-disposable";
import { useLedMaterial } from "../shared/use-synced-materials";
import type { FormatSpec, MaterialRole } from "./format-specs";

/**
 * The colourway slots as a loudspeaker uses them. The cabinet is always the body; the baffle,
 * waveguide and trim follow the format's material roles. A "detail" trim is anodised aluminium in
 * the detail colour (the colourway's detail slot itself is a satin finish), and so is the badge.
 */
export interface SpeakerSlots {
  cabinet: MeshPhysicalMaterial;
  baffle: MeshPhysicalMaterial;
  waveguide: MeshPhysicalMaterial;
  trim: MeshPhysicalMaterial;
  badge: MeshPhysicalMaterial;
  /** Aluminium plinth of a tower. */
  plinth: MeshPhysicalMaterial;
  grille: MeshPhysicalMaterial;
  light: Material;
}

/**
 * Brushed aluminium in the colour of a slot. It copies the slot's colour every frame, so it takes
 * part in the colourway cross-fade, and re-derives its finish values when the colour changes (a
 * dark anodised coat is partly dielectric, see finishes.ts).
 */
function useAnodisedMaterial(source: MeshPhysicalMaterial, name: string): MeshPhysicalMaterial {
  const material = useDisposable(() => createFinishMaterial("brushed-metal", `#${source.color.getHexString()}`, name), name);
  useFrame(() => {
    if (material.color.equals(source.color)) return;
    material.color.copy(source.color);
    applyScalars(material, finishScalars("brushed-metal", material.color));
  });
  return material;
}

export function useSpeakerSlots(materials: ColorwayMaterials, spec: FormatSpec): SpeakerSlots {
  const anodised = useAnodisedMaterial(materials.detail, "speaker-trim");
  const light = useLedMaterial(materials.detail);
  const role = (slot: MaterialRole): MeshPhysicalMaterial =>
    slot === "body" ? materials.body : slot === "accent" ? materials.accent : anodised;
  return {
    cabinet: materials.body,
    baffle: role(spec.roles.baffle),
    waveguide: role(spec.roles.waveguide),
    trim: role(spec.roles.trim),
    badge: anodised,
    plinth: materials.accent,
    grille: materials.soft,
    light,
  };
}
