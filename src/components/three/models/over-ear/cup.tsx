"use client";

import { MathUtils, type MeshPhysicalMaterial } from "three";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { Driver } from "../shared/driver";
import { CableSocket, WirelessControls } from "./cup-controls";
import { cupTransform, type CupSide } from "./cup-frame";
import { cupStack, type CupGeometries } from "./cup-geometry";
import type { OverEarLayout } from "./layout";

/**
 * One ear cup: cushion, baffle, driver, housing (with trim ring and controls) and the outer cap or
 * grille. Explode moves the layers outwards along the cup axis, keeping their order, so a scroll
 * story can open the cup one layer at a time.
 */
export const CUP_LAYERS = ["cushion", "baffle", "driver", "housing", "cap"] as const;
export type CupLayer = (typeof CUP_LAYERS)[number];

const QUARTER_TURN = Math.PI / 2;

/** Offset of a layer along the cup axis for an explode amount (later layers start a little later). */
export function layerOffset(layer: CupLayer, explode: number, step: number): number {
  const index = CUP_LAYERS.indexOf(layer);
  if (index <= 0) return 0;
  const delay = (index - 1) * 0.08;
  const local = MathUtils.clamp((explode - delay) / (1 - delay), 0, 1);
  return MathUtils.smootherstep(local, 0, 1) * index * step;
}

interface CupProps {
  side: CupSide;
  layout: OverEarLayout;
  geometries: CupGeometries;
  materials: ColorwayMaterials;
  grilleMaterial: MeshPhysicalMaterial | null;
  explode: number;
}

export function Cup({ side, layout, geometries, materials, grilleMaterial, explode }: CupProps) {
  const studio = getStudioMaterials();
  const stack = cupStack(layout);
  const { position, rotationY } = cupTransform(layout, side);
  const offset = (layer: CupLayer) => layerOffset(layer, explode, layout.explodeStep);
  const isOpen = layout.params.back === "open";
  const isExploded = explode > 1e-3;
  const wallZ = stack.housing + layout.housingThickness / 2;

  return (
    <group name={`cup-${side}`} position={position} rotation-y={rotationY}>
      <mesh name={`cushion-${side}`} geometry={geometries.cushion} material={materials.soft} castShadow receiveShadow />
      <mesh
        name={`baffle-${side}`}
        geometry={geometries.baffle}
        material={studio.baffleCloth}
        position-z={stack.baffle + offset("baffle")}
        receiveShadow
      />
      <Driver
        name={`driver-${side}`}
        radius={layout.driverRadius}
        visible={isExploded}
        position-z={stack.driver + offset("driver")}
        rotation-x={-QUARTER_TURN}
      />
      <group name={`housing-${side}`} position-z={offset("housing")}>
        <mesh geometry={geometries.trim} material={materials.accent} position-z={stack.trim} castShadow receiveShadow />
        <mesh geometry={geometries.housing} material={materials.body} position-z={stack.housing} castShadow receiveShadow />
        {layout.params.wired ? (
          (side === "left" || isOpen) && <CableSocket side={side} layout={layout} wallZ={wallZ} />
        ) : (
          <WirelessControls side={side} layout={layout} materials={materials} wallZ={wallZ} />
        )}
      </group>
      <group name={`cap-${side}`} position-z={offset("cap")}>
        {isOpen ? (
          <>
            <mesh geometry={geometries.grilleRim} material={materials.body} position-z={stack.outer - 0.001} castShadow receiveShadow />
            <mesh geometry={geometries.grille} material={grilleMaterial ?? materials.accent} position-z={stack.grille} receiveShadow />
          </>
        ) : (
          <>
            <mesh geometry={geometries.cap} material={materials.body} position-z={stack.cap} castShadow receiveShadow />
            <mesh
              geometry={geometries.badge}
              material={materials.accent}
              position-z={stack.badge}
              rotation-x={QUARTER_TURN}
              castShadow
            />
          </>
        )}
      </group>
    </group>
  );
}
