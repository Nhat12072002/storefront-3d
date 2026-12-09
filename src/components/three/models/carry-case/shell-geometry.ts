import type { BufferGeometry } from "three";

import { buildLoft, type LoftRow } from "../../geometry/loft";
import { insetShape, scaleShape, type SuperellipseShape } from "../../geometry/superellipse";
import { FABRIC_NORMAL } from "../../materials/procedural-textures";
import { drapeShellUvs, wrapWeave } from "./drape-uv";
import type { CarryCaseLayout } from "./layout";

/**
 * The two moulded shells and the zip tape between them.
 *
 * Each shell is one smooth loft of outline rings stacked up the case: a flat bottom (or a domed
 * top), a generous round-over into the side wall, and at the parting line a small roll where the
 * nylon cover wraps over the shell's edge and turns in towards the zip. Inside the roll each shell
 * is closed by a flat ring, hidden behind the tape. The tape is a plain band standing in the gap.
 *
 * Lofts are built along +Z and turned so +Z points up. The nylon is draped over each shell from
 * its flat face (see drape-uv), so the weave never shows a seam.
 */
const SEGMENTS = 160;
const CAP_RINGS = 8;
const BEVEL_STEPS = 12;
const LIP_STEPS = 6;
/** The closing ring under each roll sits this far inside it, well behind the tape. */
const CLOSE_INSET = 0.004;
const QUARTER_TURN = Math.PI / 2;
const TO_UPRIGHT = -Math.PI / 2;

export interface ShellGeometries {
  base: BufferGeometry;
  lid: BufferGeometry;
  tape: BufferGeometry;
}

/** Loft rows of one shell and the row where its flat face meets the round-over. */
interface ShellProfile {
  rows: LoftRow[];
  edgeRow: number;
}

function flatRings(shape: SuperellipseShape, w: number, growing: boolean): LoftRow[] {
  const rows: LoftRow[] = [];
  for (let ring = 0; ring < CAP_RINGS; ring += 1) rows.push({ shape: scaleShape(shape, ring / CAP_RINGS), w });
  return growing ? rows : rows.reverse();
}

function baseProfile(layout: CarryCaseLayout): ShellProfile {
  const { outline, bottomRadius, lip, baseTop } = layout;
  const rows = flatRings(insetShape(outline, bottomRadius), 0, true);
  const edgeRow = rows.length;
  for (let step = 0; step <= BEVEL_STEPS; step += 1) {
    const angle = (step / BEVEL_STEPS) * QUARTER_TURN;
    rows.push({ shape: insetShape(outline, bottomRadius * (1 - Math.sin(angle))), w: bottomRadius * (1 - Math.cos(angle)) });
  }
  // Up the wall, then the cover rolls over the shell's edge towards the zip.
  for (let step = 0; step <= LIP_STEPS; step += 1) {
    const angle = (step / LIP_STEPS) * QUARTER_TURN;
    rows.push({ shape: insetShape(outline, lip * (1 - Math.cos(angle))), w: baseTop - lip + lip * Math.sin(angle) });
  }
  const closing = insetShape(outline, lip + CLOSE_INSET);
  return { rows: [...rows, { shape: closing, w: baseTop }, ...flatRings(closing, baseTop, false)], edgeRow };
}

function lidProfile(layout: CarryCaseLayout): ShellProfile {
  const { outline, topRadius, lip, lidBottom, height, dome } = layout;
  const closing = insetShape(outline, lip + CLOSE_INSET);
  const rows = [...flatRings(closing, lidBottom, true), { shape: closing, w: lidBottom }];
  for (let step = 0; step <= LIP_STEPS; step += 1) {
    const angle = (step / LIP_STEPS) * QUARTER_TURN;
    rows.push({ shape: insetShape(outline, lip * (1 - Math.sin(angle))), w: lidBottom + lip * (1 - Math.cos(angle)) });
  }
  const shoulder = height - dome - topRadius;
  for (let step = 0; step <= BEVEL_STEPS; step += 1) {
    const angle = (step / BEVEL_STEPS) * QUARTER_TURN;
    rows.push({ shape: insetShape(outline, topRadius * (1 - Math.cos(angle))), w: shoulder + topRadius * Math.sin(angle) });
  }
  const edgeRow = rows.length - 1;
  // The top face crowns gently towards the middle.
  const top = insetShape(outline, topRadius);
  for (let ring = CAP_RINGS - 1; ring >= 0; ring -= 1) {
    const scale = ring / CAP_RINGS;
    rows.push({ shape: scaleShape(top, scale), w: height - dome * scale * scale });
  }
  return { rows, edgeRow };
}

function shell(profile: ShellProfile, wallDirection: 1 | -1): BufferGeometry {
  const loft = buildLoft(profile.rows, { segments: SEGMENTS });
  return drapeShellUvs(loft, { segments: SEGMENTS, edgeRow: profile.edgeRow, wallDirection }).rotateX(TO_UPRIGHT);
}

export function buildShellGeometries(layout: CarryCaseLayout): ShellGeometries {
  const tape = insetShape(layout.outline, layout.tapeInset);
  const band = buildLoft(
    [
      { shape: tape, w: layout.baseTop - layout.lip },
      { shape: tape, w: layout.lidBottom + layout.lip },
    ],
    { segments: SEGMENTS },
  );
  return {
    base: shell(baseProfile(layout), 1),
    lid: shell(lidProfile(layout), -1),
    tape: wrapWeave(band, FABRIC_NORMAL.tileMetres).rotateX(TO_UPRIGHT),
  };
}
