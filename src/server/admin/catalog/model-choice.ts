import "server-only";

import { modelDescriptorSchema, type Colorway, type ModelDescriptor } from "@/lib/three/model-descriptor";
import type { ModelChoice } from "@/lib/validation/admin/catalog";

/**
 * The 3D model the admin forms choose: a procedural family and its shape. The palettes stay the
 * product's own (one per colour it is sold in); a product without a model gets the starter palette.
 */

/**
 * The palette of a colour before anyone tunes it: the body in the variant's swatch (as every seeded
 * product has it), aluminium trim and graphite soft parts, colours the catalogue already uses.
 */
const STARTER_ACCENT_HEX = "#a9acb0";
const STARTER_SOFT_HEX = "#2e2e30";

export function starterColorway(bodyHex: string): Pick<Colorway, "body" | "accent" | "soft"> {
  return { body: bodyHex, accent: STARTER_ACCENT_HEX, soft: STARTER_SOFT_HEX };
}

/** A new model of the chosen family and shape, with a starter palette per colour, every default applied. */
export function newModel(choice: ModelChoice, colors: ReadonlyArray<{ key: string; hex: string }>): ModelDescriptor {
  return modelDescriptorSchema.parse({
    kind: "procedural",
    family: choice.family,
    params: choice.params,
    colorways: Object.fromEntries(colors.map((color) => [color.key, starterColorway(color.hex)])),
  });
}

/**
 * The product's model with the chosen family and shape. A procedural model keeps its palettes; a
 * product without a model gets a new one. A model file is not the forms' to change: null (no change).
 */
export function applyModelChoice(
  current: ModelDescriptor | null,
  choice: ModelChoice,
  colors: ReadonlyArray<{ key: string; hex: string }>,
): ModelDescriptor | null {
  if (current === null) return colors.length > 0 ? newModel(choice, colors) : null;
  if (current.kind !== "procedural") return null;
  return modelDescriptorSchema.parse({ ...current, family: choice.family, params: choice.params });
}
