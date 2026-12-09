import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { buildLathe, roundedDiscProfile } from "../../geometry/lathe";
import { buildRectSlab } from "../../geometry/rect-loft";
import { sampleRectOutline } from "../../geometry/rect-outline";
import { buildSectionLoft, type SectionRing } from "../../geometry/section-loft";
import { buildCapGeometries, type CapGeometries } from "./cap-geometry";
import type { SoundbarLayout } from "./layout";
import { sampleWrapSection } from "./wrap-section";

/**
 * Geometry of the bar, centred on the bar's middle (the model lifts it by `centerY`). Lofts are
 * built along +Z with the cross-section in XY and turned so the bar runs along X.
 */
export type SoundbarGeometries = CapGeometries & {
  body: BufferGeometry;
  wrap: BufferGeometry;
  feet: BufferGeometry;
  touch: BufferGeometry;
  light: BufferGeometry;
};

const TO_BAR_AXIS = -Math.PI / 2;
/** The body and the wrap run this far into the end caps, so no seam can open between them. */
const INTO_CAP = 0.0015;
/** Rings across the zone where the cloth is drawn into the seam at each end cap. */
const END_RINGS = 8;
/** How much of its offset the cloth loses at the end caps (it is pulled into the joint). */
const END_DRAW = 0.8;

const FOOT = { lengthShare: 0.82, width: 0.012, insetZ: 0.022, embed: 0.0006 } as const;
/** Touch marks either side of the status light, centred on the top deck (x offsets in metres). */
const TOUCH = { radius: 0.0017, height: 0.00028, offsets: [-0.07, -0.042, 0.042, 0.07] } as const;
const LIGHT = { halfLength: 0.016, halfWidth: 0.00085, height: 0.0003 } as const;

function buildBody(layout: SoundbarLayout): BufferGeometry {
  const section = sampleRectOutline(layout.bodyOutline);
  const end = layout.capInnerX + INTO_CAP;
  return buildSectionLoft([
    { section, w: -end },
    { section, w: end },
  ]).rotateY(TO_BAR_AXIS);
}

/** Share of the wrap's offset left at `distance` from an end cap's joint (the cloth is drawn into it). */
function drawShare(distance: number, zone: number): number {
  if (zone <= 0) return 1;
  // The cloth rises from the joint like a quarter round and lies at full height past the zone.
  return 1 - END_DRAW * (1 - Math.sin((Math.min(distance / zone, 1) * Math.PI) / 2));
}

/** Wrap rings: one straight span along the bar, drawn in over the last few millimetres before each cap. */
function buildWrap(layout: SoundbarLayout): BufferGeometry {
  const { wrap, bodyOutline } = layout;
  const section = (share: number) =>
    sampleWrapSection({ outline: bodyOutline, offset: wrap.offset * share, bottomSeam: wrap.bottomSeam, topSeam: wrap.topSeam, roll: wrap.roll, tuck: wrap.tuck });
  const steps = wrap.endTuck > 0 ? END_RINGS : 0;
  // Right end, from the start of the draw zone to inside the cap; the left end mirrors it.
  const right: SectionRing[] = [];
  for (let ring = 0; ring <= steps; ring += 1) {
    const distance = steps === 0 ? 0 : wrap.endTuck * (1 - ring / steps);
    right.push({ section: section(drawShare(distance, wrap.endTuck)), w: layout.capInnerX - distance });
  }
  right.push({ section: section(drawShare(0, wrap.endTuck)), w: layout.capInnerX + INTO_CAP });
  const left = [...right].reverse().map((ring) => ({ section: ring.section, w: -ring.w }));
  return buildSectionLoft([...left, ...right]).rotateY(TO_BAR_AXIS);
}

function buildFeet(layout: SoundbarLayout): BufferGeometry {
  const strip = buildRectSlab({
    outline: { halfWidth: (layout.length * FOOT.lengthShare) / 2, halfHeight: FOOT.width / 2, radius: FOOT.width / 2 - 0.0005 },
    back: 0,
    // Up to the body's underside (inset from the caps' silhouette) and a little into it.
    front: layout.footHeight + (layout.capOutline.halfHeight - layout.bodyOutline.halfHeight) + FOOT.embed,
    backRadius: 0.0004,
    frontRadius: 0.0009,
  }).rotateX(-Math.PI / 2);
  const z = layout.depth / 2 - FOOT.insetZ;
  const feet = mergeGeometries([strip.clone().translate(0, -layout.centerY, z), strip.clone().translate(0, -layout.centerY, -z)]);
  strip.dispose();
  return feet;
}

/** Centre of the top deck behind the wrap's seam, as a world z offset. */
export function deckCenterZ(layout: SoundbarLayout): number {
  const back = -(layout.bodyOutline.halfWidth - layout.bodyOutline.radius);
  return (back + layout.wrap.topSeam) / 2;
}

function buildControls(layout: SoundbarLayout): { touch: BufferGeometry; light: BufferGeometry } {
  const top = layout.bodyOutline.halfHeight - 0.00005;
  const z = deckCenterZ(layout);
  const dot = buildLathe(roundedDiscProfile(TOUCH.radius, TOUCH.height, TOUCH.height * 0.6), 32);
  const touch = mergeGeometries(TOUCH.offsets.map((x) => dot.clone().translate(x, top, z)));
  dot.dispose();
  const light = buildRectSlab({
    outline: { halfWidth: LIGHT.halfLength, halfHeight: LIGHT.halfWidth, radius: LIGHT.halfWidth },
    back: 0,
    front: LIGHT.height,
    backRadius: 0.0001,
    frontRadius: 0.00014,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, top, z);
  return { touch, light };
}

export function buildSoundbarGeometries(layout: SoundbarLayout): SoundbarGeometries {
  return {
    body: buildBody(layout),
    wrap: buildWrap(layout),
    feet: buildFeet(layout),
    ...buildControls(layout),
    ...buildCapGeometries(layout),
  };
}
