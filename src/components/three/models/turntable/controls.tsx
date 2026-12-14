"use client";

import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile } from "../../geometry/lathe";
import { mergeParts } from "../../geometry/parts";
import { buildRectSlab } from "../../geometry/rect-loft";
import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { buildKnob } from "../shared/knob-geometry";
import { useDisposableRecord } from "../shared/use-disposable";
import { useLedMaterial } from "../shared/use-synced-materials";
import { turntableLayoutKey, type TurntableLayout } from "./layout";

/**
 * Controls on the plinth top, in its front left corner where a right-handed listener does not
 * reach across the arm:
 * - belt deck: one round speed button with a 33 and a 45 light beside it (33 lit);
 * - direct deck: an illuminated power knob in the corner, a start/stop key along the front edge
 *   and 33 / 45 / 78 keys along the left edge, a light beside the selected speed.
 * Keys sit in shallow dark bezels, like keys set into a cast top plate.
 */
const QUARTER_TURN = Math.PI / 2;
const BEZEL = { margin: 0.0014, height: 0.0007 } as const;
const BELT_BUTTON = { inset: [0.03, 0.032], radius: 0.0068, height: 0.0032, ledOffset: [0.014, 0.0045] } as const;
const LED = { radius: 0.0011, height: 0.0005 } as const;
const POWER_KNOB = { inset: 0.0315, radius: 0.0125, height: 0.014 } as const;
const START_KEY = { inset: [0.081, 0.0265], halfWidth: 0.013, halfDepth: 0.0075, height: 0.0035 } as const;
const SPEED_KEYS = { insetX: 0.0215, firstInsetZ: 0.075, pitch: 0.016, halfWidth: 0.0045, halfDepth: 0.0055, height: 0.0026, ledX: 0.0095 } as const;

/** Rounded key or bezel lying on the plinth top, from y = 0 up to `height`. */
function flatKey(halfWidth: number, halfDepth: number, height: number, corner: number): BufferGeometry {
  const edge = Math.min(height / 2, 0.0009);
  return buildRectSlab({ outline: { halfWidth, halfHeight: halfDepth, radius: corner }, back: 0, front: height, backRadius: 0.0002, frontRadius: edge }).rotateX(
    -QUARTER_TURN,
  );
}

function led(x: number, z: number): BufferGeometry {
  return buildLathe(roundedDiscProfile(LED.radius, LED.height, 0.0002), 20).translate(x, -0.0001, z);
}

function beltControls(layout: TurntableLayout) {
  const x = -layout.width / 2 + BELT_BUTTON.inset[0];
  const z = layout.depth / 2 - BELT_BUTTON.inset[1];
  const [ledX, ledZ] = BELT_BUTTON.ledOffset;
  const button = buildKnob({ radius: BELT_BUTTON.radius, height: BELT_BUTTON.height, chamfer: 0.0008, dish: 0.0003 });
  const bezel = buildLathe(roundedDiscProfile(BELT_BUTTON.radius + BEZEL.margin, BEZEL.height, 0.0003), 48);
  return {
    keys: button.translate(x, 0, z),
    bezels: bezel.translate(x, 0, z),
    lit: led(x + ledX, z - ledZ),
    unlit: led(x + ledX, z + ledZ),
  };
}

function directControls(layout: TurntableLayout) {
  const left = -layout.width / 2;
  const front = layout.depth / 2;
  const knobX = left + POWER_KNOB.inset;
  const knobZ = front - POWER_KNOB.inset;
  const knob = buildKnob({ radius: POWER_KNOB.radius, height: POWER_KNOB.height, chamfer: 0.0012, ridges: 48, ridgeDepth: 0.0003, knurlShare: 0.62, dish: 0.0006 });
  const startX = left + START_KEY.inset[0];
  const startZ = front - START_KEY.inset[1];
  const keys = [knob.translate(knobX, 0, knobZ), flatKey(START_KEY.halfWidth, START_KEY.halfDepth, START_KEY.height, 0.0025).translate(startX, 0, startZ)];
  const bezels = [flatKey(START_KEY.halfWidth + BEZEL.margin, START_KEY.halfDepth + BEZEL.margin, BEZEL.height, 0.0035).translate(startX, 0, startZ)];
  const speedX = left + SPEED_KEYS.insetX;
  const speedZ = (index: number) => front - SPEED_KEYS.firstInsetZ - index * SPEED_KEYS.pitch;
  for (let index = 0; index < 3; index += 1) {
    const { halfWidth, halfDepth, height } = SPEED_KEYS;
    keys.push(flatKey(halfWidth, halfDepth, height, 0.0016).translate(speedX, 0, speedZ(index)));
    bezels.push(flatKey(halfWidth + BEZEL.margin, halfDepth + BEZEL.margin, BEZEL.height, 0.0026).translate(speedX, 0, speedZ(index)));
  }
  // The power knob's ring light (the strobe lamp of the classic decks lives in this knob).
  const ring = buildLathe(
    [
      [POWER_KNOB.radius + 0.0002, 0],
      [POWER_KNOB.radius + 0.0012, 0],
      [POWER_KNOB.radius + 0.0012, 0.0009],
      [POWER_KNOB.radius + 0.0002, 0.0012],
    ],
    64,
  ).translate(knobX, 0, knobZ);
  const lit = mergeParts([ring, led(speedX + SPEED_KEYS.ledX, speedZ(0))]);
  return { keys: mergeParts(keys), bezels: mergeParts(bezels), lit, unlit: mergeParts([led(speedX + SPEED_KEYS.ledX, speedZ(1)), led(speedX + SPEED_KEYS.ledX, speedZ(2))]) };
}

/** The deck's keys, their bezels and lights (built ahead by geometry-plan.ts). */
export function buildControls(layout: TurntableLayout) {
  return layout.params.drive === "belt" ? beltControls(layout) : directControls(layout);
}

export function controlsGeometryKey(layout: TurntableLayout): string {
  return `${turntableLayoutKey(layout)}:controls`;
}

/** Named part: controls. */
export function Controls({ layout, materials }: { layout: TurntableLayout; materials: ColorwayMaterials }) {
  const geometries = useDisposableRecord(() => buildControls(layout), controlsGeometryKey(layout));
  const studio = getStudioMaterials();
  const light = useLedMaterial(materials.detail);

  return (
    <group name="controls" position-y={layout.plinthTop}>
      <mesh geometry={geometries.keys} material={materials.accent} castShadow receiveShadow />
      <mesh geometry={geometries.bezels} material={studio.blackPlastic} receiveShadow />
      <mesh geometry={geometries.lit} material={light} />
      <mesh geometry={geometries.unlit} material={studio.cavity} />
    </group>
  );
}
