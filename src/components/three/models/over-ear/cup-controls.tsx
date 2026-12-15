"use client";

import type { ReactNode } from "react";
import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { buildSlab } from "../../geometry/rounded-slab";
import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { completeSteps } from "../shared/geometry-prebuild";
import { useDisposableRecord } from "../shared/use-disposable";
import { useLedMaterial } from "../shared/use-synced-materials";
import { localTheta, wallPlacement, type CupSide, type WallPlacement } from "./cup-frame";
import { layoutKey, type OverEarLayout } from "./layout";

/**
 * Controls on the cup's side wall: a knurled volume dial and a button on the right cup; a mode
 * button, a status light and the USB-C port on the left (wireless models), or the cable socket
 * (wired models). Angles are front based (see cup-frame.ts).
 */
const DIAL = { radius: 0.0052, height: 0.0056, ridges: 40, ridgeDepth: 0.00022, angle: 72 } as const;
const BUTTON = { a: 0.0042, b: 0.0016, thickness: 0.0013 } as const;
const PORT = { a: 0.0044, b: 0.0015 } as const;
const SOCKET = { outer: 0.0034, inner: 0.0017, depth: 0.0018, angle: 248 } as const;
const LED = { radius: 0.00085, angle: 214 } as const;
const QUARTER_TURN = Math.PI / 2;

function buildKnurledDial(): BufferGeometry {
  const chamfer = 0.0005;
  const { radius, height } = DIAL;
  const profile: LathePoint[] = [
    [0, 0],
    [radius - chamfer, 0],
    [radius, chamfer],
    [radius, height - chamfer],
    [radius - chamfer, height],
    [radius * 0.55, height],
    [radius * 0.5, height - 0.0003],
    [0, height - 0.0003],
  ];
  const segments = DIAL.ridges * 6;
  const geometry = buildLathe(profile, segments);
  const position = geometry.getAttribute("position");
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const z = position.getZ(index);
    const r = Math.hypot(x, z);
    if (Math.abs(r - radius) > 1e-6) continue;
    const angle = Math.atan2(z, x);
    const scale = (r - DIAL.ridgeDepth * Math.abs(Math.sin(angle * DIAL.ridges))) / r;
    position.setXYZ(index, x * scale, position.getY(index), z * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export interface ControlGeometries {
  dial: BufferGeometry;
  button: BufferGeometry;
  port: BufferGeometry;
  led: BufferGeometry;
  socket: BufferGeometry;
}

/**
 * The controls' geometry, one piece a step (the knurled dial and the rounded slabs are each a few
 * thousand vertices): the prebuild runs a step per task, a model that mounts without it runs them
 * all (completeSteps).
 */
export function* controlGeometrySteps(): Generator<void, ControlGeometries, undefined> {
  const dial = buildKnurledDial();
  yield;
  const button = buildSlab({ shape: { ...BUTTON, n: 2.4 }, thickness: BUTTON.thickness, backRadius: 0.0003, frontRadius: 0.0006, frontDome: 0.0002 }, 48);
  yield;
  const port = buildSlab({ shape: { ...PORT, n: 3.2 }, thickness: 0.0008, backRadius: 0.0002, frontRadius: 0.0003 }, 40);
  yield;
  const led = buildLathe(roundedDiscProfile(LED.radius, 0.0004, 0.0002), 24);
  const socket = buildLathe(
    [
      [SOCKET.inner, SOCKET.depth * 0.2],
      [SOCKET.inner, SOCKET.depth],
      [SOCKET.outer, SOCKET.depth],
      [SOCKET.outer, 0],
    ],
    40,
  );
  return { dial, button, port, led, socket };
}

/** The controls' prebuild key: the same pieces for every layout, keyed by it so models never share one. */
export function controlGeometryKey(layout: OverEarLayout): string {
  return `${layoutKey(layout)}:controls`;
}

/** One build of the controls for both cups of a model. */
export function useControlGeometries(layout: OverEarLayout): ControlGeometries {
  return useDisposableRecord(() => completeSteps(controlGeometrySteps()), controlGeometryKey(layout));
}

function OnWall({ placement, children }: { placement: WallPlacement; children: ReactNode }) {
  return (
    <group position={placement.position} quaternion={placement.quaternion}>
      {children}
    </group>
  );
}

interface CupControlsProps {
  side: CupSide;
  layout: OverEarLayout;
  geometries: ControlGeometries;
  materials: ColorwayMaterials;
  /** Local z of the middle of the housing. */
  wallZ: number;
}

/** Controls of a wireless cup. */
export function WirelessControls({ side, layout, geometries, materials, wallZ }: CupControlsProps) {
  const studio = getStudioMaterials();
  const led = useLedMaterial(materials.detail);
  const place = (angle: number, offset = 0) => wallPlacement(layout.cup, localTheta(side, angle), wallZ, offset);

  if (side === "right") {
    return (
      <>
        <OnWall placement={place(DIAL.angle, -0.0004)}>
          <mesh geometry={geometries.dial} material={materials.accent} rotation-x={QUARTER_TURN} castShadow receiveShadow />
        </OnWall>
        <OnWall placement={place(DIAL.angle + 30, -0.0004)}>
          <mesh geometry={geometries.button} material={materials.accent} castShadow receiveShadow />
        </OnWall>
      </>
    );
  }
  return (
    <>
      <OnWall placement={place(DIAL.angle + 6, -0.0004)}>
        <mesh geometry={geometries.button} material={materials.accent} castShadow receiveShadow />
      </OnWall>
      <OnWall placement={place(LED.angle, -0.0002)}>
        <mesh geometry={geometries.led} material={led} rotation-x={QUARTER_TURN} />
      </OnWall>
      <OnWall placement={place(LED.angle + 22, -0.0006)}>
        <mesh geometry={geometries.port} material={studio.cavity} />
      </OnWall>
    </>
  );
}

/** Cable socket of a wired cup. */
export function CableSocket({ side, layout, geometries, wallZ }: Omit<CupControlsProps, "materials">) {
  const studio = getStudioMaterials();
  return (
    <OnWall placement={wallPlacement(layout.cup, localTheta(side, SOCKET.angle), wallZ, -0.0008)}>
      <mesh geometry={geometries.socket} material={studio.steel} rotation-x={QUARTER_TURN} castShadow />
    </OnWall>
  );
}

export const SOCKET_ANGLE = SOCKET.angle;
