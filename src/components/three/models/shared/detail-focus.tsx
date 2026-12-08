"use client";

import type { Vector3 } from "three";

import { PART_NAMES } from "../types";

/**
 * Invisible box around a model's most photogenic detail (a dial, a hinge, a stitched seam).
 * The "detail" camera view frames this box; it never renders and never casts shadows.
 */
export function DetailFocus({ center, size }: { center: Vector3; size: number }) {
  return (
    <mesh name={PART_NAMES.detailFocus} position={center} visible={false} userData={{ excludeFromFit: true }}>
      <boxGeometry args={[size, size, size]} />
    </mesh>
  );
}
