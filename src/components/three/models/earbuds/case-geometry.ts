import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { buildLoft, type LoftRow } from "../../geometry/loft";
import { buildSlab, slabRows } from "../../geometry/rounded-slab";
import { insetShape, scaleShape, type SuperellipseShape } from "../../geometry/superellipse";
import type { CaseLayout, EarbudsLayout } from "./layout";

/**
 * Charging case shells. The closed case is a rounded slab standing on its base (outline seen from
 * above, rounded bottom and top edges). It is cut at the lid seam: the base keeps the lower rows
 * and is closed by a rounded rim and a shallow deck the buds sit in; the lid keeps the upper rows
 * and is hollowed out underneath. Both are single smooth lofts.
 *
 * Lofts are built along +Z and turned so +Z points up. The lid is built upside down (its top at
 * w = 0) so that its hollow faces into the case, then turned over.
 */
export interface CaseGeometries {
  base: BufferGeometry;
  /** Lid with its hinge axis at the origin (rotate about X to open). */
  lid: BufferGeometry;
  well: BufferGeometry;
  hinge: BufferGeometry;
  led: BufferGeometry;
}

const SEGMENTS = 96;
const LIP_ROWS = 4;
const DECK_RINGS = 3;

function outerRows(shell: CaseLayout): LoftRow[] {
  return slabRows({
    shape: { a: shell.width / 2, b: shell.depth / 2, n: shell.outline },
    thickness: shell.height,
    backRadius: shell.bottomRadius,
    frontRadius: shell.topRadius,
    bevelSegments: 12,
    capRings: 8,
  });
}

/** Outline of the case at height `y`, interpolated between the profile rows. */
function outlineAt(rows: readonly LoftRow[], y: number): SuperellipseShape {
  for (let index = 1; index < rows.length; index += 1) {
    const [low, high] = [rows[index - 1], rows[index]];
    if (y < low.w || y > high.w || high.w === low.w) continue;
    const t = (y - low.w) / (high.w - low.w);
    return { a: low.shape.a + (high.shape.a - low.shape.a) * t, b: low.shape.b + (high.shape.b - low.shape.b) * t, n: high.shape.n };
  }
  return rows[rows.length - 1].shape;
}

/** Rounded rim from the outer seam ring inward over the wall (w grows toward the rim's crest). */
function lipRows(seam: SuperellipseShape, w: number, wall: number, crest: number): LoftRow[] {
  const rows: LoftRow[] = [];
  for (let step = 1; step <= LIP_ROWS; step += 1) {
    const angle = (step / LIP_ROWS) * Math.PI;
    rows.push({ shape: insetShape(seam, (wall * (1 - Math.cos(angle))) / 2), w: w + crest * Math.sin(angle) });
  }
  return rows;
}

/** Flat floor from an outline to a pole at height `w`. */
function floorRows(outline: SuperellipseShape, w: number): LoftRow[] {
  return Array.from({ length: DECK_RINGS }, (_, index) => ({ shape: scaleShape(outline, 1 - (index + 1) / DECK_RINGS), w }));
}

function buildBase(shell: CaseLayout, rows: readonly LoftRow[]): BufferGeometry {
  const seam = outlineAt(rows, shell.splitY);
  const inner = insetShape(seam, shell.wall);
  const fillet = insetShape(seam, shell.wall + 0.0004);
  const loft: LoftRow[] = [
    ...rows.filter((row) => row.w < shell.splitY),
    { shape: seam, w: shell.splitY },
    ...lipRows(seam, shell.splitY, shell.wall, 0.0004),
    { shape: inner, w: shell.deckY + 0.0004 },
    { shape: fillet, w: shell.deckY },
    ...floorRows(fillet, shell.deckY),
  ];
  return buildLoft(loft, { segments: SEGMENTS }).rotateX(-Math.PI / 2);
}

function buildLid(shell: CaseLayout, rows: readonly LoftRow[]): BufferGeometry {
  const seam = outlineAt(rows, shell.splitY);
  const lidHeight = shell.height - shell.splitY;
  const inner = insetShape(seam, shell.wall);
  const ceiling = insetShape(seam, shell.wall + 0.0006);
  // Upside down: w' = height - y, so the top of the lid is w' = 0.
  const upper = rows
    .filter((row) => row.w > shell.splitY)
    .map((row) => ({ shape: row.shape, w: shell.height - row.w }))
    .reverse();
  const loft: LoftRow[] = [
    ...upper,
    { shape: seam, w: lidHeight },
    ...lipRows(seam, lidHeight, shell.wall, 0.0003),
    { shape: inner, w: lidHeight - shell.lidCavity + 0.0006 },
    { shape: ceiling, w: lidHeight - shell.lidCavity },
    ...floorRows(ceiling, lidHeight - shell.lidCavity),
  ];
  // Turn over (w' down = world up), then move the hinge axis to the origin.
  return buildLoft(loft, { segments: SEGMENTS })
    .rotateX(Math.PI / 2)
    .translate(0, shell.height - shell.hingeY, -shell.hingeZ);
}

const HINGE_RADIUS = 0.0015;

function buildHinge(shell: CaseLayout): BufferGeometry {
  const half = shell.width * 0.16;
  const profile: LathePoint[] = [
    [0, -half],
    [HINGE_RADIUS * 0.75, -half],
    [HINGE_RADIUS, -half + 0.0004],
    [HINGE_RADIUS, half - 0.0004],
    [HINGE_RADIUS * 0.75, half],
    [0, half],
  ];
  return buildLathe(profile, 32).rotateZ(Math.PI / 2);
}

export function buildCaseGeometries(layout: EarbudsLayout): CaseGeometries {
  const shell = layout.case;
  const rows = outerRows(shell);
  const [wellA, wellB] = layout.wellSize;
  return {
    base: buildBase(shell, rows),
    lid: buildLid(shell, rows),
    well: buildSlab({ shape: { a: wellA, b: wellB, n: 2.2 }, thickness: 0.0003, backRadius: 0.0001, frontRadius: 0.0001 }, 48).rotateX(-Math.PI / 2),
    hinge: buildHinge(shell),
    led: buildLathe(roundedDiscProfile(0.0008, 0.0004, 0.0002), 24).rotateX(Math.PI / 2),
  };
}
