import { BufferGeometry, Float32BufferAttribute } from "three";

import type { SampledOutline } from "./rect-outline";
import { addTangents } from "./tangents";

/**
 * Loft of pre-sampled cross-sections: rings in the local XY plane at height `w` along +Z, every
 * ring with the same number of samples. Closed outlines repeat their first sample; open profiles
 * (the cloth wrapped round the front of the bar) simply end, which leaves the inside of the wrap
 * open where the body hides it. The soundbar and the carry case are built from it.
 *
 * Normals are analytic, like rect-loft's: the section's own normal tilted by the direction the
 * surface travels from ring to ring. A long straight run therefore shades perfectly flat, and the
 * cloth pulled into the seam at each end cap curves smoothly instead of showing facets.
 *
 * UVs are metres: u along the loft axis, v along the section, so the weave of the cloth and the
 * holes of a grille keep their real size and run straight along the bar.
 */
export interface SectionRing {
  section: SampledOutline;
  w: number;
}

const DEGENERATE = 1e-12;

function writeVertices(rings: readonly SectionRing[], positions: Float32Array, normals: Float32Array, uvs: Float32Array) {
  const columns = rings[0].section.count;
  rings.forEach((ring, row) => {
    const previous = rings[Math.max(row - 1, 0)];
    const next = rings[Math.min(row + 1, rings.length - 1)];
    const { section } = ring;
    for (let column = 0; column < columns; column += 1) {
      const vertex = row * columns + column;
      positions.set([section.x[column], section.y[column], ring.w], vertex * 3);
      uvs.set([ring.w, section.s[column]], vertex * 2);
      const nx = section.nx[column];
      const ny = section.ny[column];
      const dx = next.section.x[column] - previous.section.x[column];
      const dy = next.section.y[column] - previous.section.y[column];
      const dz = next.w - previous.w;
      // Section tangent × travel direction: the normal lies in the plane of the section normal and +Z.
      const x = nx * dz;
      const y = ny * dz;
      const z = -(nx * dx + ny * dy);
      const length = Math.hypot(x, y, z);
      normals.set(length > DEGENERATE ? [x / length, y / length, z / length] : [nx, ny, 0], vertex * 3);
    }
  });
}

function writeIndices(rows: number, columns: number): number[] {
  const indices: number[] = [];
  for (let row = 0; row < rows - 1; row += 1) {
    for (let column = 0; column < columns - 1; column += 1) {
      const a = row * columns + column;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  return indices;
}

/** Builds the loft. Sections run counter-clockwise and rings from low to high `w`, so faces point out. */
export function buildSectionLoft(rings: readonly SectionRing[]): BufferGeometry {
  const columns = rings[0].section.count;
  const positions = new Float32Array(rings.length * columns * 3);
  const normals = new Float32Array(positions.length);
  const uvs = new Float32Array(rings.length * columns * 2);
  writeVertices(rings, positions, normals, uvs);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(writeIndices(rings.length, columns));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return addTangents(geometry);
}
