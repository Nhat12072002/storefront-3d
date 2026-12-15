"use client";

import { CatmullRomCurve3, Quaternion, Vector3, type BufferGeometry } from "three";

import { buildLathe, type LathePoint } from "../../geometry/lathe";
import { buildSweep, circleSection } from "../../geometry/sweep";
import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { useDisposableRecord } from "../shared/use-disposable";
import { SOCKET_ANGLE } from "./cup-controls";
import { cupToWorld, localTheta, wallPlacement, type CupSide } from "./cup-frame";
import { cupStack } from "./cup-geometry";
import { layoutKey, type OverEarLayout } from "./layout";

/**
 * Cable for wired headphones: it leaves the socket at the bottom front of the cup, drops to the
 * table and lies in a loose curve in front of the headphones, ending in a 3.5 mm plug. Open-back
 * models take a cable on each cup, joined by a splitter.
 */
const CABLE_RADIUS = 0.0017;
const PLUG_RADIUS = 0.0036;
const STRAIN_RELIEF = 0.016;
const UP = new Vector3(0, 1, 0);

function socketFrame(layout: OverEarLayout, side: CupSide) {
  const stack = cupStack(layout);
  const placement = wallPlacement(layout.cup, localTheta(side, SOCKET_ANGLE), stack.housing + layout.housingThickness / 2, 0.0008);
  const normal = new Vector3(0, 0, 1).applyQuaternion(placement.quaternion);
  const start = cupToWorld(layout, side, placement.position);
  const outward = cupToWorld(layout, side, placement.position.clone().addScaledVector(normal, STRAIN_RELIEF)).sub(start).normalize();
  return { start, outward };
}

/** Thicker strain reliefs at the socket and the plug, thin cable in between. */
function cableScale(length: number) {
  const relief = STRAIN_RELIEF / length;
  return (t: number): readonly [number, number] => {
    const end = Math.min(t, 1 - t);
    const scale = end < relief ? 1 + 0.7 * (1 - end / relief) : 1;
    return [scale, scale];
  };
}

function groundPoint(x: number, z: number): Vector3 {
  return new Vector3(x, CABLE_RADIUS, z);
}

/** Where the plug lies on the table, and the direction it points (away from the cable). */
function plugPose(layout: OverEarLayout) {
  const span = layout.innerX + layout.pivotZ;
  const front = layout.cup.a + 0.03;
  return { span, front, plugEnd: new Vector3(span * 0.95, PLUG_RADIUS, front + 0.05), plugDirection: new Vector3(0.82, 0, 0.57).normalize() };
}

function buildCables(layout: OverEarLayout): BufferGeometry[] {
  const isDual = layout.params.back === "open";
  const left = socketFrame(layout, "left");
  const { span, front, plugEnd, plugDirection } = plugPose(layout);
  const leftPath = [
    left.start,
    left.start.clone().addScaledVector(left.outward, STRAIN_RELIEF),
    groundPoint(-span * 1.02, front * 0.9),
    groundPoint(-span * 0.55, front + 0.035),
  ];
  const trunk = [groundPoint(-span * 0.05, front + 0.052), groundPoint(span * 0.55, front + 0.03), plugEnd.clone().addScaledVector(plugDirection, -0.012), plugEnd];

  const curves: Vector3[][] = [];
  if (isDual) {
    const right = socketFrame(layout, "right");
    const splitter = groundPoint(-span * 0.3, front + 0.045);
    curves.push([...leftPath.slice(0, 3), splitter]);
    curves.push([right.start, right.start.clone().addScaledVector(right.outward, STRAIN_RELIEF), groundPoint(span * 0.9, front * 0.7), groundPoint(span * 0.2, front + 0.02), splitter]);
    curves.push([splitter, ...trunk]);
  } else {
    curves.push([...leftPath, ...trunk]);
  }
  return curves.map((points) => {
    const path = new CatmullRomCurve3(points, false, "centripetal");
    const length = path.getLength();
    return buildSweep({ path, section: circleSection(CABLE_RADIUS, 12), segments: Math.ceil(length / 0.0015), caps: true, scaleAt: cableScale(length) });
  });
}

const PLUG_PROFILE: LathePoint[] = [
  [CABLE_RADIUS * 1.4, -0.002],
  [PLUG_RADIUS * 0.8, 0.003],
  [PLUG_RADIUS, 0.006],
  [PLUG_RADIUS, 0.019],
  [PLUG_RADIUS * 0.82, 0.0205],
  [0.0018, 0.0205],
  [0, 0.0205],
];
const PIN_PROFILE: LathePoint[] = [
  [0, 0.02],
  [0.00175, 0.02],
  [0.00175, 0.0325],
  [0.0012, 0.0335],
  [0.00135, 0.0342],
  [0.0008, 0.0352],
  [0, 0.0354],
];

type GeometryRecord = Record<string, BufferGeometry>;

type CableGeometries = GeometryRecord & { plug: BufferGeometry; pin: BufferGeometry };

/** The cable runs, plug and pin as one record (built ahead by geometry-plan.ts). */
export function buildCable(layout: OverEarLayout): CableGeometries {
  const cables = buildCables(layout);
  return {
    ...Object.fromEntries(cables.map((geometry, index) => [`cable${index}`, geometry])),
    plug: buildLathe(PLUG_PROFILE, 40),
    pin: buildLathe(PIN_PROFILE, 32),
  };
}

export function cableGeometryKey(layout: OverEarLayout): string {
  return `${layoutKey(layout)}:cable`;
}

export function Cable({ layout, materials }: { layout: OverEarLayout; materials: ColorwayMaterials }) {
  const built = useDisposableRecord(() => buildCable(layout), cableGeometryKey(layout));
  const studio = getStudioMaterials();
  const { plugEnd, plugDirection } = plugPose(layout);
  const quaternion = new Quaternion().setFromUnitVectors(UP, plugDirection);
  const cableKeys = Object.keys(built).filter((name) => name.startsWith("cable"));

  return (
    <group name="cable">
      {cableKeys.map((name) => (
        <mesh key={name} geometry={built[name]} material={studio.cable} castShadow receiveShadow />
      ))}
      <group position={plugEnd} quaternion={quaternion}>
        <mesh geometry={built.plug} material={materials.accent} castShadow receiveShadow />
        <mesh geometry={built.pin} material={studio.steel} castShadow />
      </group>
    </group>
  );
}
