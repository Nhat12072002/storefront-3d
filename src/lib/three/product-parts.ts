import type { ProceduralFamily } from "@/lib/three/model-descriptor";
import type { ProductSpec } from "@/types/catalog";

/**
 * The parts of a product worth naming, as a parts drawing lists them: the model's named object,
 * what the drawing calls it, and a short note taken from the catalogue (a clause of the materials
 * line, or a spec value), never written by hand. The Anatomy sections, the anatomy stills and the
 * viewer's parts list all read the same entries, so a part is named and described once.
 *
 * Pure and free of three.js: the server resolves the notes, the client gets plain entries.
 */

export interface PartEntry {
  /** Name of the part's object in the model (`object.getObjectByName`). */
  part: string;
  /** What the drawing calls the part, in sentence case. */
  name: string;
  /** From the catalogue: a clause of the materials line or a spec value; null when none applies. */
  note: string | null;
  /** Camera height (degrees) the part is best seen from in the 3D viewer; the view's own when absent. */
  elevation?: number;
  /** Camera heading (degrees, 0 = front, 90 = the product's right) facing the part in the 3D viewer. */
  azimuth?: number;
  /** Hidden while the product is assembled (inside a cup): the viewer opens the explode to show it. */
  opens?: boolean;
}

export interface ProductPartsInput {
  family: ProceduralFamily;
  specs: readonly ProductSpec[];
  /** The catalogue's materials line: clauses separated by commas. */
  materials: string;
}

export interface ProductPartsOptions {
  /** Names of the objects the model really has: entries for other parts are left out. */
  names?: ReadonlySet<string>;
  /** Leave out the entries whose note does not resolve. */
  requireNote?: boolean;
}

/** Where a part's note comes from. */
type NoteSource = { materials: RegExp } | { spec: string } | null;

interface PartDefinition {
  part: string;
  name: string;
  note: NoteSource;
  elevation?: number;
  azimuth?: number;
  opens?: boolean;
}

/**
 * Over-ear headphones, outside in along the right cup's axis, then what holds the cups. Only the
 * right cup is listed: it faces the camera in every drawing (azimuth 54° and up), and its layers
 * are the ones that come apart toward the viewer. Its cushion faces the head, so the viewer shows
 * it from the front left, past the left cup.
 */
const OVER_EAR_PARTS: readonly PartDefinition[] = [
  { part: "cushion-right", name: "Ear cushion", note: { materials: /pad|cushion|foam/i }, azimuth: 300, elevation: 14 },
  { part: "baffle-right", name: "Baffle", note: null, azimuth: 54, elevation: 22, opens: true },
  { part: "driver-right", name: "Driver", note: { spec: "Driver" }, azimuth: 54, elevation: 22, opens: true },
  { part: "housing-right", name: "Cup", note: { materials: /cup/i }, azimuth: 84, elevation: 8 },
  { part: "cap-right", name: "Cap", note: null, azimuth: 96, elevation: 16 },
  { part: "yoke-right", name: "Yoke", note: { materials: /yoke|stem|fork/i }, azimuth: 40, elevation: 18 },
  { part: "headband", name: "Headband", note: { materials: /band/i }, azimuth: 12, elevation: 34 },
];

/**
 * Turntables, by their spec sheet. Headings follow the deck's layout (turntable/layout.ts): the
 * platter on the left, the arm's pivot on its right, the motor pod in the left rear corner, the
 * speed control at the front left.
 */
const TURNTABLE_PARTS: readonly PartDefinition[] = [
  { part: "platter", name: "Platter", note: { spec: "Platter" }, azimuth: -28, elevation: 48 },
  { part: "tonearm", name: "Arm", note: { spec: "Arm" }, azimuth: 62, elevation: 30 },
  { part: "motor", name: "Motor", note: { spec: "Drive" }, azimuth: 222, elevation: 30 },
  { part: "controls", name: "Speed control", note: { spec: "Speeds" }, azimuth: -40, elevation: 26 },
  { part: "plinth", name: "Plinth", note: { spec: "Plinth" }, azimuth: 152, elevation: 12 },
  { part: "feet", name: "Feet", note: { spec: "Feet" }, azimuth: 10, elevation: 4 },
];

const FAMILY_PARTS: Partial<Record<ProceduralFamily, readonly PartDefinition[]>> = {
  "over-ear": OVER_EAR_PARTS,
  turntable: TURNTABLE_PARTS,
};

/** True for the families whose parts are listed (and, for the over-ear, drawn apart). */
export function hasProductParts(family: ProceduralFamily): boolean {
  return FAMILY_PARTS[family] !== undefined;
}

/** The materials line in its clauses, trimmed, empty ones dropped. */
function materialClauses(materials: string): string[] {
  return materials
    .split(",")
    .map((clause) => clause.trim())
    .filter((clause) => clause.length > 0);
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function resolveNote(source: NoteSource, specs: readonly ProductSpec[], clauses: readonly string[]): string | null {
  if (source === null) return null;
  if ("spec" in source) {
    const value = specs.find((spec) => spec.label === source.spec)?.value.trim();
    return value ? value : null;
  }
  const clause = clauses.find((candidate) => source.materials.test(candidate));
  return clause ? capitalise(clause) : null;
}

/**
 * The parts list of a product, in drawing order. A family without a parts table has none. With
 * `names`, a part the model does not have is left out (a wired-only part, a deck without a motor
 * pod); with `requireNote`, so is a part the catalogue says nothing about.
 */
export function productParts(input: ProductPartsInput, options: ProductPartsOptions = {}): PartEntry[] {
  const definitions = FAMILY_PARTS[input.family] ?? [];
  const clauses = materialClauses(input.materials);
  const entries: PartEntry[] = [];
  for (const definition of definitions) {
    if (options.names && !options.names.has(definition.part)) continue;
    const note = resolveNote(definition.note, input.specs, clauses);
    if (options.requireNote && note === null) continue;
    const entry: PartEntry = { part: definition.part, name: definition.name, note };
    if (definition.elevation !== undefined) entry.elevation = definition.elevation;
    if (definition.azimuth !== undefined) entry.azimuth = definition.azimuth;
    if (definition.opens) entry.opens = true;
    entries.push(entry);
  }
  return entries;
}
