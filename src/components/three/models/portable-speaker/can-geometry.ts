import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile } from "../../geometry/lathe";
import { mergeParts } from "../../geometry/parts";
import { buildSlab } from "../../geometry/rounded-slab";
import { filletProfile } from "./fillet-profile";
import { buildGlyph, type GlyphName } from "./glyphs";
import type { PortableSize } from "./layout";

/**
 * Calder Can: a silicone-coated aluminium cylinder with a perforated steel band near the top,
 * where the upward-firing driver's deflector cone spreads the sound sideways. Lathes around +Y,
 * standing on y = 0. Seams between the shell, the trim rings and the cap turn inward with small
 * fillets, so each joint reads as a fine dark line the way pressed parts meet.
 *
 * The top cap carries the controls: volume − and + either side of the power key, the Bluetooth
 * key behind them and the status light in front.
 */
export interface CanGeometries {
  /** Lower shell and top cap (silicone, body). */
  shell: BufferGeometry;
  /** Foot ring and the trim rings above and below the grille (accent). */
  trims: BufferGeometry;
  grille: BufferGeometry;
  /** Silicone keys on the top (body). */
  keys: BufferGeometry;
  /** Symbols on the keys and the brand mark (detail). */
  glyphs: BufferGeometry;
  led: BufferGeometry;
  /** Strap slot in the top face (dark). */
  slot: BufferGeometry;
}

const SEGMENTS = 128;
export const CAN = {
  /** Foot ring under the shell: its rounded bottom edge is the can's base. */
  footHeight: 0.0055,
  footFillet: 0.0042,
  seamFillet: 0.0008,
  seamInset: 0.002,
  /** Trim rings sit a hair inside the shell surface so each seam reads. */
  trimInset: 0.0003,
  trimHeight: 0.0028,
  trimFillet: 0.0007,
  grilleRecess: 0.0009,
  shellTopShare: 0.6,
  grilleTopShare: 0.9,
  capFillet: 0.0085,
  keyHeight: 0.0014,
  keyEmbed: 0.0003,
  /** Keys are softly domed; symbols sit a little below the crown so their ends do not float. */
  keyDome: 0.0002,
  /** Centre key radius, volume key half sizes and their offset from the centre. */
  powerKey: 0.0064,
  volumeKey: { a: 0.0049, b: 0.0034 },
  volumeOffset: 0.0156,
  bluetoothKey: 0.0036,
  bluetoothOffset: 0.0158,
  ledOffset: 0.0165,
  ledRadius: 0.0009,
  /** Brand mark on the front of the shell: size and height as a share of the can height. */
  markSize: 0.0068,
  markShare: 0.33,
} as const;

/** Heights of the stacked parts for a can of `height`. */
export function canStack(height: number) {
  const shellTop = height * CAN.shellTopShare;
  const grilleTop = height * CAN.grilleTopShare;
  return { shellTop, lowerTrim: shellTop, grilleBottom: shellTop + CAN.trimHeight, grilleTop, capBottom: grilleTop + CAN.trimHeight };
}

function trimRing(radius: number, y: number): BufferGeometry {
  const outer = radius - CAN.trimInset;
  const inner = radius - CAN.seamInset;
  const profile = filletProfile([
    [inner, y],
    [outer, y, CAN.trimFillet],
    [outer, y + CAN.trimHeight, CAN.trimFillet],
    [inner, y + CAN.trimHeight],
  ]);
  return buildLathe(profile, SEGMENTS);
}

function footRing(radius: number): BufferGeometry {
  const outer = radius - CAN.trimInset;
  return buildLathe(
    filletProfile([
      [0, 0],
      [outer, 0, CAN.footFillet],
      [outer, CAN.footHeight, CAN.trimFillet],
      [radius - CAN.seamInset, CAN.footHeight],
    ]),
    SEGMENTS,
  );
}

function buildShell(radius: number, height: number): BufferGeometry {
  const stack = canStack(height);
  const lower = buildLathe(
    filletProfile([
      [radius - CAN.seamInset, CAN.footHeight],
      [radius, CAN.footHeight, CAN.seamFillet],
      [radius, stack.shellTop, CAN.seamFillet],
      [radius - CAN.seamInset, stack.shellTop],
    ]),
    SEGMENTS,
  );
  const cap = buildLathe(
    filletProfile([
      [radius - CAN.seamInset, stack.capBottom],
      [radius, stack.capBottom, CAN.seamFillet],
      [radius, height, CAN.capFillet],
      [0, height],
    ]),
    SEGMENTS,
  );
  return mergeParts([lower, cap]);
}

/** A key slab lying on the top face (slabs are built along +Z; turned so +Z points up). */
function key(shape: { a: number; b: number; n: number }, x: number, z: number, top: number): BufferGeometry {
  return buildSlab({ shape, thickness: CAN.keyHeight + CAN.keyEmbed, backRadius: 0.0002, frontRadius: 0.0007, frontDome: CAN.keyDome }, 64)
    .rotateX(-Math.PI / 2)
    .translate(x, top - CAN.keyEmbed, z);
}

function glyph(name: GlyphName, size: number, x: number, z: number, y: number): BufferGeometry {
  return buildGlyph(name, size).rotateX(-Math.PI / 2).translate(x, y, z);
}

export function buildCanGeometries(size: PortableSize, strapAzimuth: number, slotRadius: number): CanGeometries {
  const radius = size.width / 2;
  const { height } = size;
  const stack = canStack(height);
  const keyTop = height + CAN.keyHeight + CAN.keyDome * 0.5;
  const round = (r: number) => ({ a: r, b: r, n: 2 });
  const volume = { ...CAN.volumeKey, n: 3.4 };
  return {
    shell: buildShell(radius, height),
    trims: mergeParts([footRing(radius), trimRing(radius, stack.lowerTrim), trimRing(radius, stack.grilleTop)]),
    grille: buildLathe(
      [
        [radius - CAN.grilleRecess, stack.grilleBottom - 0.0006],
        [radius - CAN.grilleRecess, stack.grilleTop + 0.0006],
      ],
      SEGMENTS,
    ),
    keys: mergeParts([
      key(round(CAN.powerKey), 0, 0, height),
      key(volume, -CAN.volumeOffset, 0, height),
      key(volume, CAN.volumeOffset, 0, height),
      key(round(CAN.bluetoothKey), 0, -CAN.bluetoothOffset, height),
    ]),
    glyphs: mergeParts([
      glyph("power", 0.0052, 0, 0, keyTop),
      glyph("minus", 0.0038, -CAN.volumeOffset, 0, keyTop),
      glyph("plus", 0.0038, CAN.volumeOffset, 0, keyTop),
      glyph("bluetooth", 0.0042, 0, -CAN.bluetoothOffset, keyTop),
      // Facing +Z on the front of the shell, sunk by the curvature it spans.
      buildGlyph("mark", CAN.markSize).translate(0, height * CAN.markShare, radius - 0.00012),
    ]),
    led: buildLathe(roundedDiscProfile(CAN.ledRadius, 0.0004, 0.00025), 24).translate(0, height - 0.0001, CAN.ledOffset),
    slot: buildSlab({ shape: { a: 0.0068, b: 0.0013, n: 3.2 }, thickness: 0.0004, backRadius: 0.0001, frontRadius: 0.0002 }, 40)
      .rotateX(-Math.PI / 2)
      .rotateY(strapAzimuth)
      .translate(Math.sin(strapAzimuth) * slotRadius, height - 0.00035, Math.cos(strapAzimuth) * slotRadius),
  };
}
