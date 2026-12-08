import { MeshPhysicalMaterial } from "three";

import { createFinishMaterial } from "../../materials/finishes";
import { FABRIC_NORMAL } from "../../materials/procedural-textures";
import { getTexture } from "../../materials/texture-cache";

/**
 * Colour-independent materials of loudspeakers (driver cones, domes, surrounds, display glass).
 * Like the studio materials they never depend on the colourway, so one set serves every speaker
 * on the page (a page-lifetime cache: GPU programs belong to a renderer and go with it).
 */
export interface SpeakerMaterials {
  /** Pressed-paper woofer and midrange cones: dark, matte, a faint fibre texture. */
  paperCone: MeshPhysicalMaterial;
  /** Coated dust cap at the centre of a cone, a little glossier than the paper. */
  dustCap: MeshPhysicalMaterial;
  /** Half-roll rubber surround between the cone and the frame. */
  surround: MeshPhysicalMaterial;
  /** Woven silk or fabric tweeter dome. */
  silkDome: MeshPhysicalMaterial;
  /** Black display glass and status windows. */
  glass: MeshPhysicalMaterial;
  /** Rubber feet and pads. */
  footRubber: MeshPhysicalMaterial;
}

const CONE_FIBRE_SCALE = 0.18;

let shared: SpeakerMaterials | null = null;

function createPaperCone(): MeshPhysicalMaterial {
  const material = createFinishMaterial("matte", "#272624", "paper-cone");
  material.roughness = 0.82;
  material.sheen = 0.35;
  material.sheenRoughness = 0.7;
  material.sheenColor.set("#5a5753");
  // The weave normal at a fraction of its strength reads as pressed fibre, not as cloth.
  material.normalMap = getTexture(FABRIC_NORMAL);
  material.normalScale.set(CONE_FIBRE_SCALE, CONE_FIBRE_SCALE);
  return material;
}

function createSilkDome(): MeshPhysicalMaterial {
  const material = createFinishMaterial("fabric", "#1d1c1b", "silk-dome");
  material.sheenColor.set("#6d6964");
  material.sheenRoughness = 0.42;
  return material;
}

function createGlass(): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({ name: "display-glass", color: "#060607", roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 0.6 });
}

export function getSpeakerMaterials(): SpeakerMaterials {
  if (shared) return shared;
  const dustCap = createFinishMaterial("satin", "#1c1b1a", "dust-cap");
  dustCap.roughness = 0.36;
  const surround = createFinishMaterial("satin", "#151515", "surround");
  surround.roughness = 0.5;
  surround.clearcoat = 0.25;
  shared = {
    paperCone: createPaperCone(),
    dustCap,
    surround,
    silkDome: createSilkDome(),
    glass: createGlass(),
    footRubber: createFinishMaterial("matte", "#1a1a1a", "foot-rubber"),
  };
  return shared;
}
