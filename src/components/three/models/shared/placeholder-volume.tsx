"use client";

import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { useColorwayMaterials } from "../../materials/use-colorway-materials";
import { useDisposable } from "./use-disposable";
import type { Colorway } from "@/lib/three/model-descriptor";

/**
 * PLACEHOLDER building block. A rounded volume with the right real-world footprint in the
 * colourway's materials, so a family that has no real model yet still stands on the stage at the
 * right size. Replace each placeholder family with a modelled one.
 */
export interface PlaceholderBlock {
  /** Width, height, depth in metres. */
  size: readonly [number, number, number];
  /** Centre position in metres (y is usually height / 2 so the block stands on the ground). */
  position: readonly [number, number, number];
  slot: "body" | "accent" | "soft";
  radius?: number;
}

function Block({ block, material }: { block: PlaceholderBlock; material: ReturnType<typeof useColorwayMaterials>["body"] }) {
  const [width, height, depth] = block.size;
  const radius = block.radius ?? Math.min(width, height, depth) * 0.12;
  const geometry = useDisposable(() => new RoundedBoxGeometry(width, height, depth, 4, radius), `${width}:${height}:${depth}:${radius}`);
  return <mesh geometry={geometry} material={material} position={[...block.position]} castShadow receiveShadow />;
}

export function PlaceholderVolume({ colorway, blocks }: { colorway: Colorway; blocks: readonly PlaceholderBlock[] }) {
  const materials = useColorwayMaterials(colorway);
  return (
    <group name="product" userData={{ placeholder: true }}>
      {blocks.map((block, index) => (
        <Block key={index} block={block} material={materials[block.slot]} />
      ))}
    </group>
  );
}
