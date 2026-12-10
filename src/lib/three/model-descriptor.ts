/**
 * 3D model descriptor — the contract between catalog data (Product.model3d JSON),
 * the procedural model library (src/components/three/models/*) and the image renderer.
 *
 * This module is isomorphic (no three.js imports): it is used by the seed script,
 * server code and client components alike.
 *
 * A product either references a real GLB/GLTF file under /public/models (kind: "gltf")
 * or one of the built-in procedural families (kind: "procedural"). When no descriptor
 * exists, or a GLB fails to load, the UI falls back to the product's images.
 */
import { z } from "zod";

// ───────────────────────────── Colorways ─────────────────────────────

export const SURFACE_FINISHES = [
  "matte", // powder-coated / soft-touch plastic
  "satin", // anodized aluminium, eggshell lacquer
  "gloss", // piano lacquer, polished polymer
  "brushed-metal",
  "polished-metal",
  "wood", // oiled walnut / oak veneer (procedural grain)
  "leather",
  "fabric", // woven speaker cloth, knit
] as const;
export type SurfaceFinish = (typeof SURFACE_FINISHES)[number];

const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Expected a #RRGGBB colour");

/**
 * Material palette for one colour option of a product.
 * Keys of `colorways` on the descriptor match ProductVariant.colorKey.
 */
export const colorwaySchema = z.object({
  /** Main shell: ear cups, cabinet, plinth, chassis. */
  body: hexColorSchema,
  bodyFinish: z.enum(SURFACE_FINISHES).default("satin"),
  /** Structural/secondary parts: yokes, trim rings, knobs, feet, tonearm. */
  accent: hexColorSchema,
  accentFinish: z.enum(SURFACE_FINISHES).default("brushed-metal"),
  /** Soft goods: ear cushions, headband pad, grille cloth, straps. */
  soft: hexColorSchema,
  softFinish: z.enum(["leather", "fabric"]).default("leather"),
  /** Small highlights: indicator light, logo inlay, stitching. Optional. */
  detail: hexColorSchema.optional(),
});
export type Colorway = z.infer<typeof colorwaySchema>;

const colorwaysSchema = z.record(z.string().min(1), colorwaySchema);

// ───────────────────────────── Procedural families ─────────────────────────────

export const PROCEDURAL_FAMILIES = [
  "over-ear",
  "earbuds",
  "bookshelf-speaker",
  "portable-speaker",
  "soundbar",
  "turntable",
  "amplifier",
  "headphone-stand",
  "carry-case",
] as const;
export type ProceduralFamily = (typeof PROCEDURAL_FAMILIES)[number];

/** Per-family shape parameters. Every field has a default so `params` may be partial or omitted. */
export const familyParamSchemas = {
  "over-ear": z.object({
    cupShape: z.enum(["round", "oval", "squircle"]).default("oval"),
    band: z.enum(["single", "split", "suspension"]).default("single"),
    back: z.enum(["closed", "open"]).default("closed"),
    yoke: z.enum(["fork", "stem", "ring"]).default("fork"),
    wired: z.boolean().default(false),
  }),
  earbuds: z.object({
    style: z.enum(["stem", "bean", "sport-hook"]).default("stem"),
    caseShape: z.enum(["pill", "pebble", "square"]).default("pebble"),
    caseOpen: z.boolean().default(true),
  }),
  "bookshelf-speaker": z.object({
    format: z.enum(["bookshelf", "monitor", "tower"]).default("bookshelf"),
    drivers: z.union([z.literal(2), z.literal(3)]).default(2),
    grille: z.boolean().default(false),
    pair: z.boolean().default(true),
  }),
  "portable-speaker": z.object({
    shape: z.enum(["cylinder", "pill", "lantern", "brick"]).default("cylinder"),
    strap: z.boolean().default(true),
  }),
  soundbar: z.object({
    /** Defaults to the compact bar: the catalog lists it first and sells it at the base price. */
    length: z.enum(["compact", "full"]).default("compact"),
    fabric: z.boolean().default(true),
  }),
  turntable: z.object({
    plinth: z.enum(["slab", "rounded"]).default("slab"),
    dustCover: z.boolean().default(false),
    drive: z.enum(["belt", "direct"]).default("belt"),
    record: z.boolean().default(true),
  }),
  amplifier: z.object({
    style: z.enum(["integrated", "tube", "dac"]).default("integrated"),
    knobs: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
    meters: z.boolean().default(false),
  }),
  "headphone-stand": z.object({
    style: z.enum(["arc", "post", "hook"]).default("arc"),
  }),
  "carry-case": z.object({
    shape: z.enum(["oval", "box"]).default("oval"),
  }),
} as const satisfies Record<ProceduralFamily, z.ZodType>;

export type FamilyParams = {
  [F in ProceduralFamily]: z.infer<(typeof familyParamSchemas)[F]>;
};

/** `params` is passed already wrapped in `.prefault({})` so it may be partial or omitted in authored data. */
function proceduralVariant<F extends ProceduralFamily, P extends z.ZodType>(family: F, params: P) {
  return z.object({
    kind: z.literal("procedural"),
    family: z.literal(family),
    params,
    /** Material palette per ProductVariant.colorKey. Must contain every colour the product is sold in. */
    colorways: colorwaysSchema,
  });
}

const proceduralDescriptorSchema = z.discriminatedUnion("family", [
  proceduralVariant("over-ear", familyParamSchemas["over-ear"].prefault({})),
  proceduralVariant("earbuds", familyParamSchemas.earbuds.prefault({})),
  proceduralVariant("bookshelf-speaker", familyParamSchemas["bookshelf-speaker"].prefault({})),
  proceduralVariant("portable-speaker", familyParamSchemas["portable-speaker"].prefault({})),
  proceduralVariant("soundbar", familyParamSchemas.soundbar.prefault({})),
  proceduralVariant("turntable", familyParamSchemas.turntable.prefault({})),
  proceduralVariant("amplifier", familyParamSchemas.amplifier.prefault({})),
  proceduralVariant("headphone-stand", familyParamSchemas["headphone-stand"].prefault({})),
  proceduralVariant("carry-case", familyParamSchemas["carry-case"].prefault({})),
]);
export type ProceduralDescriptor = z.infer<typeof proceduralDescriptorSchema>;

// ───────────────────────────── GLTF ─────────────────────────────

/**
 * A real model file. `src` must point at a file that exists under /public/models/.
 * Never reference a path that is not in the repository: the admin UI and loader verify it.
 */
const gltfDescriptorSchema = z.object({
  kind: z.literal("gltf"),
  src: z
    .string()
    .regex(/^\/models\/[a-zA-Z0-9/_-]+\.(glb|gltf)$/, "Expected a path like /models/products/name.glb"),
  /** Uniform scale applied after auto-centering (1 = fit the default stage). */
  scale: z.number().positive().default(1),
  /** Initial rotation around the vertical axis, in degrees. */
  rotationY: z.number().default(0),
});
export type GltfDescriptor = z.infer<typeof gltfDescriptorSchema>;

// ───────────────────────────── Union + helpers ─────────────────────────────

export const modelDescriptorSchema = z.union([proceduralDescriptorSchema, gltfDescriptorSchema]);
export type ModelDescriptor = z.infer<typeof modelDescriptorSchema>;
/** Shape accepted when authoring data (defaults not yet applied). */
export type ModelDescriptorInput = z.input<typeof modelDescriptorSchema>;

/** Parse untrusted JSON (e.g. Product.model3d). Returns null when absent or invalid. */
export function parseModelDescriptor(value: unknown): ModelDescriptor | null {
  if (value === null || value === undefined) return null;
  const result = modelDescriptorSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** Resolve the palette for a colour key, falling back to the first defined colourway. */
export function resolveColorway(descriptor: ProceduralDescriptor, colorKey: string | null | undefined): Colorway {
  const exact = colorKey ? descriptor.colorways[colorKey] : undefined;
  if (exact) return exact;
  const [first] = Object.values(descriptor.colorways);
  if (!first) {
    throw new Error(`Model descriptor for family "${descriptor.family}" defines no colorways`);
  }
  return first;
}
