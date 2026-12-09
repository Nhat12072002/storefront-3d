import { Matrix4, Vector3 } from "three";

import { outlineAt, type CarryCaseLayout } from "./layout";

/**
 * Frames along the zip. Parts of the zip (teeth, sliders, stops, the carry loop) are modelled in a
 * local frame: x along the zip, y up, z out of the case with z = 0 on the tape's surface.
 */
const TABLE_SAMPLES = 1440;
const UP = new Vector3(0, 1, 0);
const FULL_TURN = Math.PI * 2;

export interface ZipFrame {
  position: Vector3;
  /** Along the zip, towards growing φ. */
  tangent: Vector3;
  /** Out of the case, horizontal. */
  normal: Vector3;
}

/** Frame on the tape surface at front-based angle φ and height y. */
export function zipFrame(layout: CarryCaseLayout, phi: number, y: number, offset = 0): ZipFrame {
  const point = outlineAt(layout, phi, offset - layout.tapeInset);
  const normal = new Vector3(point.nx, 0, point.nz);
  return { position: new Vector3(point.x, y, point.z), tangent: new Vector3().crossVectors(normal, UP), normal };
}

/** Matrix taking local zip coordinates (x along, y up, z out) to the case. */
export function frameMatrix(frame: ZipFrame): Matrix4 {
  const along = new Vector3().crossVectors(UP, frame.normal);
  return new Matrix4().makeBasis(along, UP, frame.normal).setPosition(frame.position);
}

/** `angle` wrapped into (−π, π]. */
function wrapAngle(angle: number): number {
  return angle - FULL_TURN * Math.round(angle / FULL_TURN);
}

/**
 * Front-based outline angle φ of the outline point seen in direction ψ from the centre. Points of
 * a superellipse crowd towards its corners when φ steps evenly (on a boxy outline one step of φ
 * jumps a centimetre across the middle of a flat side); stepping ψ evenly moves along the outline
 * at a steady pace, so tables built on ψ stay accurate everywhere.
 */
export function phiAtPolar(layout: CarryCaseLayout, psi: number): number {
  const { a, b, n } = layout.outline;
  const cos = Math.cos(psi);
  const sin = Math.sin(psi);
  const radius = (Math.abs(cos / a) ** n + Math.abs(sin / b) ** n) ** (-1 / n);
  const x = radius * cos;
  const z = radius * sin;
  const phi = Math.atan2(Math.sign(z) * Math.abs(z / b) ** (n / 2), Math.sign(x) * Math.abs(x / a) ** (n / 2));
  return psi + wrapAngle(phi - psi);
}

/** Direction ψ from the centre of the outline point at front-based angle φ. */
function polarAt(layout: CarryCaseLayout, phi: number): number {
  const point = outlineAt(layout, phi, 0);
  return phi + wrapAngle(Math.atan2(point.z, point.x) - phi);
}

/**
 * Angles between `from` and `to` spaced evenly by arc length along the tape, `spacing` apart
 * (teeth and stitches must keep their real pitch round the tight ends of the outline too).
 */
export function stationsAlong(layout: CarryCaseLayout, from: number, to: number, spacing: number): number[] {
  const start = polarAt(layout, from);
  const end = polarAt(layout, to);
  const psis = new Float64Array(TABLE_SAMPLES + 1);
  const lengths = new Float64Array(TABLE_SAMPLES + 1);
  let previous = outlineAt(layout, from, -layout.tapeInset);
  for (let index = 0; index <= TABLE_SAMPLES; index += 1) {
    const psi = start + ((end - start) * index) / TABLE_SAMPLES;
    const point = outlineAt(layout, phiAtPolar(layout, psi), -layout.tapeInset);
    psis[index] = psi;
    lengths[index] = index === 0 ? 0 : lengths[index - 1] + Math.hypot(point.x - previous.x, point.z - previous.z);
    previous = point;
  }
  const total = lengths[TABLE_SAMPLES];
  const count = Math.max(1, Math.floor(total / spacing));
  const stations: number[] = [];
  let cursor = 0;
  for (let station = 0; station < count; station += 1) {
    const target = ((station + 0.5) / count) * total;
    while (cursor < TABLE_SAMPLES - 1 && lengths[cursor + 1] < target) cursor += 1;
    const span = lengths[cursor + 1] - lengths[cursor];
    const mix = span > 0 ? (target - lengths[cursor]) / span : 0;
    stations.push(phiAtPolar(layout, psis[cursor] + (psis[cursor + 1] - psis[cursor]) * mix));
  }
  return stations;
}
