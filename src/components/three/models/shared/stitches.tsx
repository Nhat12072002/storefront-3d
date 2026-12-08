"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { CapsuleGeometry, Matrix4, Quaternion, Vector3, type Curve, type InstancedMesh, type Material } from "three";

import { useDisposable } from "./use-disposable";

/**
 * A row of stitches along a curve (cushion seams, headband pads, case lips): one instanced
 * capsule per stitch, oriented along the curve. Each stitch is a few millimetres long, so the row
 * reads as a fine dashed line at product-shot distance and as thread in close-ups.
 */
export interface StitchesProps {
  curve: Curve<Vector3>;
  material: Material;
  /** Stitch length and gap, metres. */
  length?: number;
  gap?: number;
  radius?: number;
  /** Portion of the curve to cover, [start, end] in 0..1. */
  range?: readonly [number, number];
}

const DEFAULT_LENGTH = 0.0021;
const DEFAULT_GAP = 0.0011;
const DEFAULT_RADIUS = 0.00028;
const UP = new Vector3(0, 1, 0);

export function Stitches({ curve, material, length = DEFAULT_LENGTH, gap = DEFAULT_GAP, radius = DEFAULT_RADIUS, range = [0, 1] }: StitchesProps) {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useDisposable(() => new CapsuleGeometry(radius, length, 3, 6), `stitch:${radius}:${length}`);
  const [start, end] = range;
  const count = useMemo(() => {
    const total = curve.getLength() * (end - start);
    return Math.max(0, Math.floor(total / (length + gap)));
  }, [curve, start, end, length, gap]);

  useLayoutEffect(() => {
    const instances = mesh.current;
    if (!instances) return;
    const matrix = new Matrix4();
    const quaternion = new Quaternion();
    const scale = new Vector3(1, 1, 1);
    for (let index = 0; index < count; index += 1) {
      const t = start + ((index + 0.5) / count) * (end - start);
      const point = curve.getPointAt(t);
      quaternion.setFromUnitVectors(UP, curve.getTangentAt(t));
      instances.setMatrixAt(index, matrix.compose(point, quaternion, scale));
    }
    instances.instanceMatrix.needsUpdate = true;
    instances.computeBoundingSphere();
  }, [curve, count, start, end]);

  if (count === 0) return null;
  return <instancedMesh ref={mesh} args={[geometry, material, count]} castShadow={false} receiveShadow />;
}
