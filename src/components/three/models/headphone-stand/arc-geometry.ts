import { CatmullRomCurve3, Vector3, type BufferGeometry } from "three";

import { WOOD_COLOR } from "../../materials/procedural-textures";
import type { ModelDimensions } from "../types";
import { buildStrip, type StripUvMode } from "./strip-geometry";
import { buildStripPath, offsetPoint, pointAt, type StripPath } from "./strip-path";

/**
 * Halde Arc: one strip bent in a mould. Seen from the front (the X-Y plane) it lies flat on the
 * desk as a broad foot, bends up at the back, rises leaning slightly forward and turns back on
 * itself in a tight crest, where the headband rests on a bonded leather pad; the free end hangs
 * down inside the curl. Under the foot a cork pad keeps it from sliding. The headphones hang with
 * their cups in front of and behind the strip, so the strip is narrow where they hang and widens
 * only in the foot, which gives the stand its footprint.
 *
 * Catalog size: height × front-to-back footprint of the curve × width of the foot.
 */
export const ARC_DEFAULT_DIMENSIONS: ModelDimensions = [0.27, 0.13, 0.12];

const DEG = Math.PI / 180;
const ARC = {
  /** Ten 0.6 mm veneers. */
  thickness: 0.006,
  /** Width of the strip above the foot (the cups hang either side of it). */
  stripWidth: 0.064,
  cork: 0.002,
  corkInset: 0.0015,
  pad: 0.0028,
  padInset: 0.004,
  /** Pads are bonded slightly into the strip so their eased edges meet it without a gap. */
  embed: 0.0002,
  /** Centre-line radii of the bend out of the foot and of the crest. */
  footBend: 0.028,
  crestBend: 0.034,
  /** Forward lean of the rising part and how far the free end turns back past vertical. */
  lean: 7 * DEG,
  curl: 26 * DEG,
  freeEnd: 0.026,
  /** The flare of the foot ends this far along it, so the bend itself has a constant width. */
  taperEndShare: 0.92,
  /** Flare profile: the side edges curve in like the bell of a lamp base. */
  flareExponent: 2,
  padHalfAngle: 46 * DEG,
  edgeRadius: 0.0018,
  /** Equal to the edge radius: the end round-over meets the edges in a smooth ball corner. */
  endRadius: 0.0018,
  cornerRadius: 0.018,
  stitchInset: 0.0028,
  stitchMargin: 0.004,
  /** Finer grain across the strip than on a cabinet: narrow veneer flitches. */
  grainAcross: 1.5,
} as const;

export interface ArcLayout {
  height: number;
  footprint: number;
  footWidth: number;
  path: StripPath;
  footLength: number;
  /** Path distance of the top of the crest and the pad's range. */
  crestS: number;
  padFrom: number;
  padTo: number;
}

export function computeArcLayout([height, footprint, footWidth]: ModelDimensions): ArcLayout {
  const { thickness: t, footBend, crestBend, lean, curl } = ARC;
  const footY = ARC.cork + t / 2;
  // The foot reaches from the front edge of the footprint to the back of the bend.
  const footLength = footprint - footBend - t / 2;
  // Rising run that puts the top of the pad at the catalog height.
  const crestTop = height - t / 2 - ARC.pad + ARC.embed;
  const rise = (crestTop - crestBend + crestBend * Math.sin(lean) - (footY + footBend + footBend * Math.sin(lean))) / Math.cos(lean);
  const path = buildStripPath({ x: footprint / 2, y: footY, heading: Math.PI }, [
    { kind: "line", length: footLength },
    { kind: "arc", radius: footBend, sweep: Math.PI / 2 + lean },
    { kind: "line", length: Math.max(rise, 0.02) },
    { kind: "arc", radius: crestBend, sweep: Math.PI + curl },
    { kind: "line", length: ARC.freeEnd },
  ]);
  const crestStart = footLength + footBend * (Math.PI / 2 + lean) + Math.max(rise, 0.02);
  const crestS = crestStart + crestBend * (Math.PI / 2 - lean);
  const padHalf = crestBend * ARC.padHalfAngle;
  return { height, footprint, footWidth, path, footLength, crestS, padFrom: crestS - padHalf, padTo: crestS + padHalf };
}

/** Width of the strip along the path: a foot flaring out towards its tip, then the strip. */
function stripWidth(layout: ArcLayout) {
  const taperTo = layout.footLength * ARC.taperEndShare;
  return (s: number) => {
    const rest = 1 - Math.min(Math.max(s / taperTo, 0), 1);
    return ARC.stripWidth + (layout.footWidth - ARC.stripWidth) * rest ** ARC.flareExponent;
  };
}

export interface ArcGeometries {
  strip: BufferGeometry;
  pad: BufferGeometry;
  cork: BufferGeometry;
}

export function buildArcGeometries(layout: ArcLayout, uv: StripUvMode): ArcGeometries {
  const width = stripWidth(layout);
  const t = ARC.thickness;
  const strip = buildStrip({
    path: layout.path,
    from: 0,
    to: layout.path.length,
    width,
    thickness: t,
    edgeRadius: ARC.edgeRadius,
    endRadius: ARC.endRadius,
    cornerRadius: ARC.cornerRadius,
    uv,
    // One tile of the wood texture spans the whole strip: the grain runs unbroken from the foot to
    // the free end (as one long veneer would), and the texture's seam falls on the two cut ends.
    uvScale: uv === "grain-along-path" ? { along: WOOD_COLOR.tileMetres / layout.path.length, across: ARC.grainAcross } : undefined,
  });
  // Both pads sit on the −N side: the outside of the crest and the underside of the foot.
  const pad = buildStrip({
    path: layout.path,
    from: layout.padFrom,
    to: layout.padTo,
    width: ARC.stripWidth - 2 * ARC.padInset,
    thickness: ARC.pad,
    offset: -(t / 2 + ARC.pad / 2 - ARC.embed),
    edgeRadius: 0.0011,
    endRadius: 0.0011,
    cornerRadius: 0.006,
  });
  const cork = buildStrip({
    path: layout.path,
    from: ARC.corkInset,
    to: layout.footLength - 0.004,
    width: (s: number) => width(s) - 2 * ARC.corkInset,
    thickness: ARC.cork,
    // The cork's top meets the strip's underside and its bottom rests on the desk (y = 0).
    offset: -(t / 2 + ARC.cork / 2),
    edgeRadius: 0.0005,
    endRadius: 0.0005,
    cornerRadius: ARC.cornerRadius - ARC.corkInset,
  });
  return { strip, pad, cork };
}

const STITCH_SAMPLES = 48;

/** Two rows of saddle stitching along the long edges of the leather pad. */
export function padStitchCurves(layout: ArcLayout): CatmullRomCurve3[] {
  const surface = -(ARC.thickness / 2 + ARC.pad - ARC.embed);
  const z = ARC.stripWidth / 2 - ARC.padInset - ARC.stitchInset;
  const from = layout.padFrom + ARC.stitchMargin;
  const to = layout.padTo - ARC.stitchMargin;
  return [-z, z].map((rowZ) => {
    const points: Vector3[] = [];
    for (let index = 0; index <= STITCH_SAMPLES; index += 1) {
      const [x, y] = offsetPoint(pointAt(layout.path, from + ((to - from) * index) / STITCH_SAMPLES), surface);
      points.push(new Vector3(x, y, rowZ));
    }
    return new CatmullRomCurve3(points);
  });
}

/** Centre of the photogenic detail (the padded crest) and the size of its focus box. */
export function arcDetailFocus(layout: ArcLayout): { center: Vector3; size: number } {
  const [x, y] = offsetPoint(pointAt(layout.path, layout.crestS), -ARC.thickness / 2);
  return { center: new Vector3(x, y - ARC.crestBend * 0.35, 0), size: ARC.stripWidth * 1.25 };
}

export function arcLayoutKey(layout: ArcLayout): string {
  return [layout.height, layout.footprint, layout.footWidth].map(String).join(":");
}
