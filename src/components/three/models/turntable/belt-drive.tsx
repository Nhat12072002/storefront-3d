"use client";

import { CatmullRomCurve3, Vector3, type BufferGeometry } from "three";

import { buildLathe, type LathePoint } from "../../geometry/lathe";
import { buildSweep, circleSection } from "../../geometry/sweep";
import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { useDisposableRecord } from "../shared/use-disposable";
import { turntableLayoutKey, type TurntableLayout } from "./layout";

/**
 * Outer-rim belt drive: a free-standing motor pod at the left rear corner of the plinth, its
 * pulley at the height of the groove round the platter's rim, and a round belt looped round both.
 * The pod stands on a rubber ring, so motor vibration does not reach the plinth. Named part: motor.
 */
const POD = { radius: 0.022, gap: 0.013, rubber: 0.0015, chamfer: 0.0012 } as const;
/** Direction from the spindle to the motor pod, seen from above (left and to the rear). */
const POD_DIRECTION = [-0.72, -0.69] as const;
const PULLEY = { radius: 0.0085, groove: 0.0008, above: 0.0045 } as const;
const BELT_RADIUS = 0.0009;
/** How deep the platter's belt groove is (see platter-geometry.ts). */
const PLATTER_GROOVE_DEPTH = 0.0012;
const ARC_POINTS = 200;
const PULLEY_POINTS = 16;
const SPAN_POINTS = 10;

function podCenter(layout: TurntableLayout): readonly [number, number] {
  const [dx, dz] = POD_DIRECTION;
  const length = Math.hypot(dx, dz);
  const distance = layout.platter.radius + POD.radius + POD.gap;
  return [layout.platter.x + (dx / length) * distance, layout.platter.z + (dz / length) * distance];
}

/** Belt centre line: the long arc round the platter, the two straight spans and the short arc round the pulley. */
function beltPath(layout: TurntableLayout, y: number): CatmullRomCurve3 {
  const [px, pz] = podCenter(layout);
  const { x: cx, z: cz } = layout.platter;
  const big = layout.platter.radius - PLATTER_GROOVE_DEPTH + BELT_RADIUS;
  const small = PULLEY.radius - PULLEY.groove + BELT_RADIUS;
  const distance = Math.hypot(px - cx, pz - cz);
  const toPulley = Math.atan2(pz - cz, px - cx);
  // The external tangents leave both circles along the same normal, `spread` either side of the centre line.
  const spread = Math.acos((big - small) / distance);
  const at = (x: number, z: number, radius: number, angle: number) => new Vector3(x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius);
  const points: Vector3[] = [];
  for (let index = 0; index < ARC_POINTS; index += 1) {
    points.push(at(cx, cz, big, toPulley + spread + ((Math.PI * 2 - spread * 2) * index) / ARC_POINTS));
  }
  const spanTo = (from: Vector3, to: Vector3) => {
    for (let index = 0; index < SPAN_POINTS; index += 1) points.push(from.clone().lerp(to, index / SPAN_POINTS));
  };
  spanTo(at(cx, cz, big, toPulley - spread), at(px, pz, small, toPulley - spread));
  for (let index = 0; index < PULLEY_POINTS; index += 1) {
    points.push(at(px, pz, small, toPulley - spread + (spread * 2 * index) / PULLEY_POINTS));
  }
  spanTo(at(px, pz, small, toPulley + spread), at(cx, cz, big, toPulley + spread));
  return new CatmullRomCurve3(points, true, "centripetal");
}

/** The motor pod, its rubber ring and pulley, and the belt swept round both (built ahead by geometry-plan.ts). */
export function buildBeltDrive(layout: TurntableLayout) {
  const beltY = layout.platter.bottom + layout.drive.platterThickness / 2;
  const podTop = beltY - PULLEY.above - layout.plinthTop;
  const pulleyTop = podTop + PULLEY.above * 2;
  const grooveY = beltY - layout.plinthTop;
  const pod: LathePoint[] = [
    [0, POD.rubber],
    [POD.radius - 0.0006, POD.rubber],
    [POD.radius, POD.rubber + 0.0006],
    [POD.radius, podTop - POD.chamfer],
    [POD.radius - POD.chamfer, podTop],
    [0, podTop],
  ];
  const { radius, groove } = PULLEY;
  const pulley: LathePoint[] = [
    [0, podTop],
    [radius, podTop],
    [radius, grooveY - 0.0018],
    [radius - groove, grooveY - 0.0007],
    [radius - groove, grooveY + 0.0007],
    [radius, grooveY + 0.0018],
    [radius, pulleyTop - 0.0006],
    [radius - 0.0006, pulleyTop],
    [0, pulleyTop],
  ];
  const path = beltPath(layout, beltY);
  return {
    pod: buildLathe(pod, 72),
    rubber: buildLathe([[0, 0], [POD.radius + 0.0004, 0], [POD.radius + 0.0004, POD.rubber], [0, POD.rubber]], 72),
    pulley: buildLathe(pulley, 48),
    belt: buildSweep({ path, section: circleSection(BELT_RADIUS, 10), segments: 720, closedPath: true, binormal: new Vector3(0, 1, 0) }),
  } satisfies Record<string, BufferGeometry>;
}

export function beltDriveGeometryKey(layout: TurntableLayout): string {
  return `${turntableLayoutKey(layout)}:belt`;
}

export function BeltDrive({ layout, materials }: { layout: TurntableLayout; materials: ColorwayMaterials }) {
  const geometries = useDisposableRecord(() => buildBeltDrive(layout), beltDriveGeometryKey(layout));
  const studio = getStudioMaterials();
  const [x, z] = podCenter(layout);

  return (
    <group name="motor">
      <group position={[x, layout.plinthTop, z]}>
        <mesh geometry={geometries.pod} material={materials.accent} castShadow receiveShadow />
        <mesh geometry={geometries.rubber} material={studio.rubber} receiveShadow />
        <mesh geometry={geometries.pulley} material={studio.steel} castShadow receiveShadow />
      </group>
      <mesh geometry={geometries.belt} material={studio.rubber} castShadow receiveShadow />
    </group>
  );
}
