"use client";

import type { BufferGeometry, Material } from "three";

/** One merged material group; renders nothing when the group is empty for this layout. */
export function GroupMesh({ geometry, material, shadows = true }: { geometry: BufferGeometry | undefined; material: Material; shadows?: boolean }) {
  if (!geometry) return null;
  return <mesh geometry={geometry} material={material} castShadow={shadows} receiveShadow />;
}
