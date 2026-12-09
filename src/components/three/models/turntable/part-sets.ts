import type { BufferGeometry, Matrix4 } from "three";

import { groupGeometries, type GeometryGroups } from "../../geometry/parts";
import { addTangents } from "../../geometry/tangents";

/**
 * Small parts of the tonearm and the controls are built one by one and then merged per material,
 * so a whole arm draws in a handful of calls. Every part gets tangents (lathes and sweeps have
 * them, primitives may not) because merging needs identical attributes on every part.
 */
export type PartMaterial = "accent" | "black" | "steel" | "detail" | "rubber";

export type PartSet = Record<PartMaterial, BufferGeometry[]>;

export function emptyPartSet(): PartSet {
  return { accent: [], black: [], steel: [], detail: [], rubber: [] };
}

/** Moves every part of `source` by `matrix` into `target`. */
export function addTransformed(target: PartSet, source: PartSet, matrix: Matrix4): PartSet {
  for (const key of Object.keys(source) as PartMaterial[]) {
    for (const part of source[key]) target[key].push(part.applyMatrix4(matrix));
  }
  return target;
}

/** One geometry per material (one draw call each); a material without parts is absent. */
export function groupPartSet(set: PartSet): GeometryGroups<PartMaterial> {
  for (const parts of Object.values(set)) {
    for (const part of parts) if (!part.hasAttribute("tangent")) addTangents(part);
  }
  return groupGeometries(set);
}
