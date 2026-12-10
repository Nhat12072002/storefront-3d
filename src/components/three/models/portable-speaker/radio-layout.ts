import { insetOutline, type RectOutline } from "../../geometry/rect-outline";
import type { PortableSize } from "./layout";

/**
 * Sotto Radio (shape "brick"): an extruded aluminium sleeve with rounded corners, open at the
 * front, where a recessed plate carries the grille cloth on the left and a control column on the
 * right: a black-glass display over a knurled volume dial, with a standby LED between them. Six
 * preset keys sit on top; the case stands on four rubber feet.
 *
 * Layout numbers are metres in case space: x across, y up from the middle of the case, z towards
 * the front. The case is lifted by its feet, so its middle sits at `centreY` above the ground.
 */
export const RADIO = {
  feet: 0.003,
  /** Corner radius of the sleeve seen from the front. */
  corner: 0.02,
  /** Round-over of the sleeve's front and back edges. */
  edge: 0.0045,
  /** Front lip, measured in from the outside of the sleeve (round-over + flat band). */
  lip: 0.0065,
  lipRound: 0.0008,
  /** How far the front plate sits behind the lip. */
  recess: 0.0032,
  /** Plate showing between the opening, the cloth and the control column. */
  margin: 0.0035,
  column: 0.074,
  clothProud: 0.0024,
  clothRound: 0.0019,
  display: { height: 0.017, inset: 0.0035, radius: 0.0022, proud: 0.0011, digits: 0.0074, pad: 0.0045 },
  dial: { radius: 0.0255, height: 0.0165, ridges: 96 },
  led: { radius: 0.0011, gap: 0.0062 },
  keys: { count: 6, width: 0.0148, depth: 0.0094, radius: 0.0021, pitch: 0.0188, height: 0.0017, embed: 0.0005, gap: 0.0007, setBack: 0.031 },
  foot: { radius: 0.0078, inset: 0.024 },
} as const;

export interface RadioLayout {
  /** Outside of the sleeve. */
  outline: RectOutline;
  centreY: number;
  front: number;
  back: number;
  /** Face of the recessed front plate. */
  panel: number;
  opening: RectOutline;
  cloth: { x: number; outline: RectOutline };
  columnX: number;
  display: { y: number; outline: RectOutline };
  dial: { x: number; y: number };
  led: { x: number; y: number };
  /** Preset keys: centres along x, their depth position and the top face of the case. */
  keys: { xs: number[]; z: number; top: number };
  /** Rubber feet centres (x, z) under the case. */
  feet: Array<readonly [number, number]>;
}

export function radioLayout(size: PortableSize): RadioLayout {
  const halfWidth = size.width / 2;
  const halfHeight = (size.height - RADIO.feet) / 2;
  const halfDepth = size.depth / 2;
  const outline: RectOutline = { halfWidth, halfHeight, radius: RADIO.corner };
  const opening = insetOutline(outline, RADIO.lip);
  const panel = halfDepth - RADIO.recess;

  // Control column against the right of the opening; the cloth fills the rest.
  const usable = opening.halfHeight - RADIO.margin;
  const columnX = opening.halfWidth - RADIO.margin - RADIO.column / 2;
  const clothLeft = -opening.halfWidth + RADIO.margin;
  const clothRight = columnX - RADIO.column / 2 - RADIO.margin;
  const cloth: RectOutline = { halfWidth: (clothRight - clothLeft) / 2, halfHeight: usable, radius: opening.radius - RADIO.margin };

  const displayHalf = { width: RADIO.column / 2 - RADIO.display.inset, height: RADIO.display.height / 2 };
  const displayY = usable - RADIO.display.inset - displayHalf.height;
  // The dial is centred in the column below the display.
  const dialY = (displayY - displayHalf.height + -usable) / 2;

  const keyRow = ((RADIO.keys.count - 1) * RADIO.keys.pitch) / 2;
  const feetX = halfWidth - RADIO.foot.inset;
  const feetZ = halfDepth - RADIO.foot.inset;
  return {
    outline,
    centreY: RADIO.feet + halfHeight,
    front: halfDepth,
    back: -halfDepth,
    panel,
    opening,
    cloth: { x: (clothLeft + clothRight) / 2, outline: cloth },
    columnX,
    display: { y: displayY, outline: { halfWidth: displayHalf.width, halfHeight: displayHalf.height, radius: RADIO.display.radius } },
    dial: { x: columnX, y: dialY },
    led: { x: columnX, y: dialY + RADIO.dial.radius + RADIO.led.gap },
    keys: {
      xs: Array.from({ length: RADIO.keys.count }, (_, index) => -keyRow + index * RADIO.keys.pitch),
      z: halfDepth - RADIO.keys.setBack,
      top: halfHeight,
    },
    feet: [
      [-feetX, -feetZ],
      [feetX, -feetZ],
      [-feetX, feetZ],
      [feetX, feetZ],
    ],
  };
}
