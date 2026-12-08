import { Color, MeshPhysicalMaterial } from "three";

import { createFinishMaterial } from "./finishes";
import { GRILLE_COLOR, GRILLE_NORMAL, GRILLE_ORM } from "./procedural-textures";
import { getTexture } from "./texture-cache";

/**
 * Colour-independent materials for the inner parts every product shares: driver diaphragms,
 * baffle cloth, rubber surrounds, magnets, plugs. Their look never depends on the colourway, so
 * one set serves every model on the page (a page-lifetime cache like the textures: GPU programs
 * belong to a renderer and are released with it).
 */
export interface StudioMaterials {
  /** Acoustic cloth over the driver (inside ear cushions, behind grilles). */
  baffleCloth: MeshPhysicalMaterial;
  /** Black moulded plastic: driver frames, port inserts, case interiors. */
  blackPlastic: MeshPhysicalMaterial;
  /** Driver surround and ear-tip cores. */
  rubber: MeshPhysicalMaterial;
  /** Coated driver dome. */
  diaphragm: MeshPhysicalMaterial;
  /** Driver cone. */
  cone: MeshPhysicalMaterial;
  /** Magnets, pole pieces, bolts. */
  darkMetal: MeshPhysicalMaterial;
  /** Plugs, contacts, pins. */
  steel: MeshPhysicalMaterial;
  /** Cable jacket. */
  cable: MeshPhysicalMaterial;
  /** Openings and seams that read as depth. */
  cavity: MeshPhysicalMaterial;
}

let shared: StudioMaterials | null = null;

export function getStudioMaterials(): StudioMaterials {
  if (shared) return shared;
  shared = {
    baffleCloth: createFinishMaterial("fabric", "#1b1b1c", "baffle-cloth"),
    blackPlastic: createFinishMaterial("matte", "#151516", "black-plastic"),
    rubber: createFinishMaterial("matte", "#1d1d1e", "rubber"),
    diaphragm: createFinishMaterial("polished-metal", "#c4c2bd", "diaphragm"),
    cone: createFinishMaterial("matte", "#2b2a29", "cone"),
    darkMetal: createFinishMaterial("brushed-metal", "#5a5b5e", "dark-metal"),
    steel: createFinishMaterial("polished-metal", "#c9cacc", "steel"),
    cable: createFinishMaterial("matte", "#18181a", "cable"),
    cavity: createFinishMaterial("matte", "#070707", "cavity"),
  };
  return shared;
}

/**
 * Perforated metal grille (open-back ear cups, speaker fronts) in a given metal colour.
 * The holes are part of the texture: dark, rough and non-metallic. Dispose it with the model.
 */
export function createGrilleMaterial(hex: string): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({ name: "grille", metalness: 1, roughness: 0.42 });
  material.color = new Color(hex);
  material.map = getTexture(GRILLE_COLOR);
  const orm = getTexture(GRILLE_ORM);
  material.roughnessMap = orm;
  material.metalnessMap = orm;
  material.normalMap = getTexture(GRILLE_NORMAL);
  material.normalScale.set(0.6, 0.6);
  return material;
}
