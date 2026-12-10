/**
 * The shape parameters of each procedural family as fields a form can draw and read back: a choice
 * for an enum or a set of numbers, a switch for a boolean, each with its default. Read from
 * familyParamSchemas (./model-descriptor.ts) so a parameter added there appears in the admin without
 * another list to keep in step; the unit tests check every family is describable.
 *
 * Isomorphic, but it loads zod: the admin pages read the fields on the server and pass them to the
 * forms as plain data.
 */
import { z } from "zod";

import { familyParamSchemas, PROCEDURAL_FAMILIES, type FamilyParams, type ProceduralFamily } from "./model-descriptor";

export type ParamValue = string | number | boolean;

export interface FamilyParamField {
  /** The key in `params`: "cupShape". */
  name: string;
  /** A choice among `options`, or an on/off switch. */
  kind: "choice" | "switch";
  /** The values a choice offers, in the schema's order; [false, true] for a switch. */
  options: ParamValue[];
  defaultValue: ParamValue;
}

function isParamValue(value: unknown): value is ParamValue {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

function describeField(family: ProceduralFamily, name: string, schema: z.ZodType): FamilyParamField {
  const problem = `Param "${name}" of family "${family}"`;
  if (!(schema instanceof z.ZodDefault)) throw new Error(`${problem} needs a default`);
  const defaultValue: unknown = schema.def.defaultValue;
  const inner = schema.unwrap();
  if (!isParamValue(defaultValue)) throw new Error(`${problem} has a default that is not a plain value`);
  if (inner instanceof z.ZodBoolean) return { name, kind: "switch", options: [false, true], defaultValue };
  if (inner instanceof z.ZodEnum) {
    return { name, kind: "choice", options: inner.options.filter(isParamValue), defaultValue };
  }
  if (inner instanceof z.ZodUnion) {
    const options = inner.options.map((option) => (option instanceof z.ZodLiteral ? option.value : undefined));
    if (options.every(isParamValue)) return { name, kind: "choice", options, defaultValue };
  }
  throw new Error(`${problem} is neither a boolean, an enum nor a set of literals`);
}

function describeFamily(family: ProceduralFamily): FamilyParamField[] {
  const shape: Record<string, z.ZodType> = familyParamSchemas[family].shape;
  return Object.entries(shape).map(([name, schema]) => describeField(family, name, schema));
}

/** Every family's fields, in the schema's order. */
export const FAMILY_PARAM_FIELDS: Readonly<Record<ProceduralFamily, readonly FamilyParamField[]>> = Object.fromEntries(
  PROCEDURAL_FAMILIES.map((family) => [family, describeFamily(family)]),
) as Record<ProceduralFamily, FamilyParamField[]>;

/** A switch posts "on" when it is on and nothing when it is off. */
const SWITCH_ON = new Set(["on", "true"]);

export type ParamsReadResult<F extends ProceduralFamily = ProceduralFamily> =
  | { ok: true; params: FamilyParams[F] }
  | { ok: false; errors: Record<string, string> };

/**
 * A family's params from the text a form posted (one entry per field name). A missing choice takes
 * its default; a value the family does not offer is an error under that field's name. Keys the
 * family does not have are ignored. The result went through the family's schema.
 */
export function readFamilyParams<F extends ProceduralFamily>(family: F, posted: Readonly<Record<string, string>>): ParamsReadResult<F> {
  const values: Record<string, ParamValue> = {};
  const errors: Record<string, string> = {};
  for (const field of FAMILY_PARAM_FIELDS[family]) {
    const text = posted[field.name];
    if (field.kind === "switch") {
      values[field.name] = text !== undefined && SWITCH_ON.has(text);
      continue;
    }
    if (text === undefined || text === "") {
      values[field.name] = field.defaultValue;
      continue;
    }
    const option = field.options.find((candidate) => String(candidate) === text);
    if (option === undefined) errors[field.name] = "Choose one of the listed options";
    else values[field.name] = option;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const parsed = familyParamSchemas[family].safeParse(values);
  if (!parsed.success) throw new Error(`Params read for family "${family}" do not fit its schema: ${parsed.error.message}`);
  return { ok: true, params: parsed.data as FamilyParams[F] };
}
