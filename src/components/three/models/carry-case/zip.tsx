"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { CatmullRomCurve3, Matrix4, Vector3, type InstancedMesh, type MeshPhysicalMaterial } from "three";

import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { Stitches } from "../shared/stitches";
import { useDisposable, useDisposableRecord } from "../shared/use-disposable";
import { carryCaseLayoutKey, outlineAt, type CarryCaseLayout } from "./layout";
import { TOOTH, buildLoop, buildTooth, buildZipHardware } from "./zip-geometry";
import { frameMatrix, phiAtPolar, stationsAlong, zipFrame } from "./zip-frame";

/**
 * The zip: one instanced row of metal teeth on the tape (alternate teeth sit a little higher and
 * lower, the way the two halves of a chain interlock), two sliders with their pulls, end stops at
 * the hinge, stitching along both edges of the tape and the carry loop.
 * Named parts: zip-teeth, zip-pulls, carry-loop.
 */
const STITCH_RISE = 0.0035;
const STITCH_OFFSET = 0.00015;
const STITCH_SAMPLES = 360;

function toothMatrices(layout: CarryCaseLayout): Matrix4[] {
  return stationsAlong(layout, layout.zipFrom, layout.zipTo, TOOTH.pitch).map((phi, index) => {
    const stagger = index % 2 === 0 ? TOOTH.stagger : -TOOTH.stagger;
    return frameMatrix(zipFrame(layout, phi, layout.splitY + stagger));
  });
}

/** Stitch line along one edge of the tape, the whole way round (the hinge is sewn too). */
function stitchCurve(layout: CarryCaseLayout, y: number): CatmullRomCurve3 {
  const points: Vector3[] = [];
  for (let index = 0; index < STITCH_SAMPLES; index += 1) {
    const point = outlineAt(layout, phiAtPolar(layout, (index / STITCH_SAMPLES) * Math.PI * 2), STITCH_OFFSET - layout.tapeInset);
    points.push(new Vector3(point.x, y, point.z));
  }
  return new CatmullRomCurve3(points, true, "centripetal");
}

function Teeth({ layout, material }: { layout: CarryCaseLayout; material: MeshPhysicalMaterial }) {
  const mesh = useRef<InstancedMesh>(null);
  const tooth = useDisposable(() => buildTooth(), "zip-tooth");
  const matrices = useMemo(() => toothMatrices(layout), [layout]);

  useLayoutEffect(() => {
    const instances = mesh.current;
    if (!instances) return;
    matrices.forEach((matrix, index) => instances.setMatrixAt(index, matrix));
    instances.instanceMatrix.needsUpdate = true;
    instances.computeBoundingSphere();
  }, [matrices]);

  return <instancedMesh name="zip-teeth" ref={mesh} args={[tooth, material, matrices.length]} castShadow receiveShadow />;
}

export function Zip({ layout, materials }: { layout: CarryCaseLayout; materials: ColorwayMaterials }) {
  const key = carryCaseLayoutKey(layout);
  const parts = useDisposableRecord(() => ({ hardware: buildZipHardware(layout), loop: buildLoop(layout) }), key);
  // The curves are rebuilt only when the layout changes (`key` identifies it).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stitches = useMemo(() => [-STITCH_RISE, STITCH_RISE].map((rise) => stitchCurve(layout, layout.splitY + rise)), [key]);

  return (
    <group name="zip">
      <Teeth key={key} layout={layout} material={materials.accent} />
      <mesh name="zip-pulls" geometry={parts.hardware} material={materials.accent} castShadow receiveShadow />
      <mesh name="carry-loop" geometry={parts.loop} material={materials.soft} castShadow receiveShadow />
      {stitches.map((curve, index) => (
        <Stitches key={index} curve={curve} material={materials.detail} />
      ))}
    </group>
  );
}
