import { resolveColorway, type ModelDescriptor, type ProceduralDescriptor } from "@/lib/three/model-descriptor";

import { finishTextureRecipes } from "./finish-textures";
import { CORK_COLOR, CORK_NORMAL, LAMINATE_EDGE_COLOR } from "./headphone-stand-textures";
import { DIFFUSER_GLOW, DIFFUSER_RIBS } from "./portable-speaker-textures";
import { BRUSHED_NORMAL, BRUSHED_ROUGHNESS, FABRIC_NORMAL, GRILLE_COLOR, GRILLE_NORMAL, GRILLE_ORM, WOOD_ORM } from "./procedural-textures";
import { CLOTH_COLOR, CLOTH_NORMAL } from "./soundbar-textures";
import type { TextureRecipe } from "./texture-recipe";
import { workerRecipe } from "./texture-registry";
import { RECORD_GROOVES_NORMAL, RECORD_GROOVES_ORM, RECORD_LABEL_PRINT } from "./turntable-textures";

/**
 * Which textures a model builds as it mounts, so the texture worker can build them first. A
 * plan that misses one costs a main-thread build, which the texture cache reports in development
 * ("[textures] built on the main thread"); one that names too many costs only worker time.
 */

/** The studio materials (studio-materials.ts): the baffle cloth is fabric, the dark metal brushed. */
const STUDIO: readonly TextureRecipe[] = [FABRIC_NORMAL, BRUSHED_NORMAL, BRUSHED_ROUGHNESS];
/** Perforated metal: createGrilleMaterial (studio-materials.ts) and the portable speakers' powder-coated grilles. */
const GRILLE: readonly TextureRecipe[] = [GRILLE_COLOR, GRILLE_ORM, GRILLE_NORMAL];
/** The record's grooves and label print (turntable/turntable-materials.ts), on every deck. */
const RECORD: readonly TextureRecipe[] = [RECORD_GROOVES_ORM, RECORD_GROOVES_NORMAL, RECORD_LABEL_PRINT];
/** The arc stand's laminate edge and cork pads (headphone-stand/stand-materials.ts). */
const ARC_STAND: readonly TextureRecipe[] = [LAMINATE_EDGE_COLOR, WOOD_ORM, CORK_COLOR, CORK_NORMAL];
/** The soundbar's wool cloth (soundbar/cloth.ts), whatever the colourway. */
const SOUNDBAR_CLOTH: readonly TextureRecipe[] = [CLOTH_COLOR, CLOTH_NORMAL];
/** The lantern's fluted, glowing diffuser (portable-speaker/materials.ts). */
const DIFFUSER: readonly TextureRecipe[] = [DIFFUSER_RIBS, DIFFUSER_GLOW];

/** The textures a family's parts use whatever the colourway, from the files that build them. */
function familyTextures(descriptor: ProceduralDescriptor): readonly TextureRecipe[] {
  switch (descriptor.family) {
    // over-ear.tsx creates the grille material for every back (and shows it on open backs).
    case "over-ear":
      return [...STUDIO, ...GRILLE];
    case "turntable":
      return [...STUDIO, ...RECORD];
    case "soundbar":
      return [...STUDIO, ...GRILLE, ...SOUNDBAR_CLOTH];
    // The can and the lantern have perforated grilles; only the lantern has a diffuser.
    case "portable-speaker":
      switch (descriptor.params.shape) {
        case "cylinder":
          return [...STUDIO, ...GRILLE];
        case "lantern":
          return [...STUDIO, ...GRILLE, ...DIFFUSER];
        default:
          return STUDIO;
      }
    case "headphone-stand":
      return descriptor.params.style === "arc" ? ARC_STAND : STUDIO;
    case "earbuds":
    case "bookshelf-speaker":
    case "amplifier":
      return STUDIO;
    case "carry-case":
      return [];
  }
}

/**
 * The keys of the worker recipes a model builds in this colourway: its family's own textures and
 * those of its colourway's finishes (the detail slot is always satin, which has none).
 */
export function texturePlan(descriptor: ModelDescriptor, colorKey: string | null | undefined): string[] {
  if (descriptor.kind !== "procedural") return [];
  const colorway = resolveColorway(descriptor, colorKey);
  const recipes = [
    ...finishTextureRecipes(colorway.bodyFinish),
    ...finishTextureRecipes(colorway.accentFinish),
    ...finishTextureRecipes(colorway.softFinish),
    ...familyTextures(descriptor),
  ];
  const keys = new Set(recipes.map((recipe) => recipe.key));
  return [...keys].filter((key) => workerRecipe(key) !== null);
}
