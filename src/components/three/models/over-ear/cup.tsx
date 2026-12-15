"use client";

import { MathUtils, type MeshPhysicalMaterial } from "three";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { Driver, type DriverGeometries } from "../shared/driver";
import { CableSocket, WirelessControls, type ControlGeometries } from "./cup-controls";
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

/** The layers that move, with the object each one is (named `${layer}-${side}` in the cup). */
export const MOVING_LAYERS = ["baffle", "driver", "housing", "cap"] as const;
export type MovingLayer = (typeof MOVING_LAYERS)[number];

/** Explode amount above which the driver shows (it only exists in exploded views). */
const DRIVER_SHOWN_FROM = 1e-3;

/** Local z of a moving layer's object for an explode amount (its rest place plus its offset). */
export function layerZ(layout: OverEarLayout, layer: MovingLayer, explode: number): number {
  const stack = cupStack(layout);
  const rest = layer === "baffle" ? stack.baffle : layer === "driver" ? stack.driver : 0;
  return rest + layerOffset(layer, explode, layout.explodeStep);
}

/** Whether the driver shows at an explode amount. */
export function isDriverShown(explode: number): boolean {
  return explode > DRIVER_SHOWN_FROM;
}

interface CupProps {
  side: CupSide;
  layout: OverEarLayout;
  geometries: CupGeometries;
  driverGeometries: DriverGeometries;
  controlGeometries: ControlGeometries;
  materials: ColorwayMaterials;
  grilleMaterial: MeshPhysicalMaterial | null;
  /**
   * Explode amount the layers are rendered at. A model driven per frame (explodeRef) renders them
   * assembled and moves them in its frame loop (use-explode-layers.ts): these props then never
   * change during a scrub, so React never puts the layers back.
   */
  explode: number;
}

export function Cup({ side, layout, geometries, driverGeometries, controlGeometries, materials, grilleMaterial, explode }: CupProps) {
  const studio = getStudioMaterials();
  const stack = cupStack(layout);
  const { position, rotationY } = cupTransform(layout, side);
  const isOpen = layout.params.back === "open";
  const wallZ = stack.housing + layout.housingThickness / 2;

  return (
    <group name={`cup-${side}`} position={position} rotation-y={rotationY}>
      <mesh name={`cushion-${side}`} geometry={geometries.cushion} material={materials.soft} castShadow receiveShadow />
      <mesh
        name={`baffle-${side}`}
        geometry={geometries.baffle}
        material={studio.baffleCloth}
        position-z={layerZ(layout, "baffle", explode)}
        receiveShadow
      />
      <Driver
        name={`driver-${side}`}
        geometries={driverGeometries}
        visible={isDriverShown(explode)}
        position-z={layerZ(layout, "driver", explode)}
        rotation-x={-QUARTER_TURN}
      />
      <group name={`housing-${side}`} position-z={layerZ(layout, "housing", explode)}>
        <mesh geometry={geometries.trim} material={materials.accent} position-z={stack.trim} castShadow receiveShadow />
        <mesh geometry={geometries.housing} material={materials.body} position-z={stack.housing} castShadow receiveShadow />
        {layout.params.wired ? (
          (side === "left" || isOpen) && <CableSocket side={side} layout={layout} geometries={controlGeometries} wallZ={wallZ} />
        ) : (
          <WirelessControls side={side} layout={layout} geometries={controlGeometries} materials={materials} wallZ={wallZ} />
        )}
      </group>
      <group name={`cap-${side}`} position-z={layerZ(layout, "cap", explode)}>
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
