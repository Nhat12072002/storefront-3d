"use client";

import { useEffect, useMemo } from "react";
import { Vector3, type MeshPhysicalMaterial } from "three";

import { createGrilleMaterial } from "../materials/studio-materials";
import { useColorwayMaterials } from "../materials/use-colorway-materials";
import { useStage } from "../stage/stage-context";
import { Cable } from "./over-ear/cable";
import { Cup } from "./over-ear/cup";
import { cupToWorld, localTheta, wallPlacement } from "./over-ear/cup-frame";
import { cupStack, useCupGeometries } from "./over-ear/cup-geometry";
import { Headband } from "./over-ear/headband";
import { computeOverEarLayout, type OverEarLayout } from "./over-ear/layout";
import { Yoke } from "./over-ear/yoke";
import { DetailFocus } from "./shared/detail-focus";
import { useDisposable } from "./shared/use-disposable";
import { PART_NAMES, type FamilyModelProps } from "./types";

/**
 * Over-ear headphones, built at real-world scale from the family params:
 * cupShape round/oval/squircle, band single/split/suspension, back closed/open (grille),
 * yoke fork/stem/ring, wired (cable and plug).
 *
 * Named parts: headband, headband-pad, slider-left/right, yoke-left/right, cup-left/right, and
 * inside each cup cushion-*, baffle-*, driver-*, housing-*, cap-*; cable when wired.
 */
const DIAL_ANGLE = 72;

function detailFocus(layout: OverEarLayout) {
  const stack = cupStack(layout);
  const wallZ = stack.housing + layout.housingThickness / 2;
  const size = layout.cup.b * 1.15;
  if (!layout.params.wired) {
    const dial = cupToWorld(layout, "right", wallPlacement(layout.cup, localTheta("right", DIAL_ANGLE), wallZ).position);
    const face = cupToWorld(layout, "right", new Vector3(0, layout.cup.b * 0.25, stack.outer));
    return { center: dial.lerp(face, 0.4), size };
  }
  const corner = new Vector3(-layout.cup.a * 0.35, layout.cup.b * 0.3, stack.outer);
  return { center: cupToWorld(layout, "right", corner), size };
}

function useGrille(layout: OverEarLayout, accentHex: string): MeshPhysicalMaterial | null {
  const isOpen = layout.params.back === "open";
  const material = useDisposable(() => createGrilleMaterial(accentHex), `grille:${accentHex}`);
  return isOpen ? material : null;
}

export function OverEarModel({ params, colorway, dimensions, explode = 0 }: FamilyModelProps<"over-ear">) {
  const layout = useMemo(() => computeOverEarLayout(params, dimensions), [params, dimensions]);
  const materials = useColorwayMaterials(colorway);
  const geometries = useCupGeometries(layout);
  const grille = useGrille(layout, colorway.accent);
  const { requestShadowUpdate } = useStage();
  const focus = useMemo(() => detailFocus(layout), [layout]);

  useEffect(() => requestShadowUpdate(), [explode, layout, requestShadowUpdate]);

  return (
    <group name={PART_NAMES.root}>
      <Headband layout={layout} materials={materials} />
      <Yoke side="left" layout={layout} materials={materials} />
      <Yoke side="right" layout={layout} materials={materials} />
      <Cup side="left" layout={layout} geometries={geometries} materials={materials} grilleMaterial={grille} explode={explode} />
      <Cup side="right" layout={layout} geometries={geometries} materials={materials} grilleMaterial={grille} explode={explode} />
      {params.wired && <Cable layout={layout} materials={materials} />}
      <DetailFocus center={focus.center} size={focus.size} />
    </group>
  );
}
