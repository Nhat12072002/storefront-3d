"use client";

import { useEffect, useMemo, useRef } from "react";
import { Vector3, type Group, type MeshPhysicalMaterial } from "three";

import { createGrilleMaterial } from "../materials/studio-materials";
import { useColorwayMaterials } from "../materials/use-colorway-materials";
import { useStage } from "../stage/stage-context";
import { Cable } from "./over-ear/cable";
import { Cup } from "./over-ear/cup";
import { useControlGeometries } from "./over-ear/cup-controls";
import { cupToWorld, localTheta, wallPlacement } from "./over-ear/cup-frame";
import { cupStack, useCupGeometries } from "./over-ear/cup-geometry";
import { Headband } from "./over-ear/headband";
import { computeOverEarLayout, layoutKey, type OverEarLayout } from "./over-ear/layout";
import { useExplodeLayers } from "./over-ear/use-explode-layers";
import { useYokeGeometries, Yoke } from "./over-ear/yoke";
import { DetailFocus } from "./shared/detail-focus";
import { useDriverGeometries } from "./shared/driver";
import { useDisposable } from "./shared/use-disposable";
import { PART_NAMES, type FamilyModelProps } from "./types";

/**
 * Over-ear headphones, built at real-world scale from the family params:
 * cupShape round/oval/squircle, band single/split/suspension, back closed/open (grille),
 * yoke fork/stem/ring, wired (cable and plug).
 *
 * Named parts: headband, headband-pad, slider-left/right, yoke-left/right, cup-left/right, and
 * inside each cup cushion-*, baffle-*, driver-*, housing-*, cap-*; cable when wired.
 *
 * The cups come apart along their axes with `explode` (stills, React-driven views) or, read every
 * frame, with `explodeRef` (scroll-scrubbed stages), which never renders the model again.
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

export function OverEarModel({ params, colorway, dimensions, explode = 0, explodeRef }: FamilyModelProps<"over-ear">) {
  const root = useRef<Group>(null);
  const layout = useMemo(() => computeOverEarLayout(params, dimensions), [params, dimensions]);
  const materials = useColorwayMaterials(colorway);
  const geometries = useCupGeometries(layout);
  const yokes = useYokeGeometries(layout);
  const drivers = useDriverGeometries(layoutKey(layout), layout.driverRadius);
  const controls = useControlGeometries(layout);
  const grille = useGrille(layout, colorway.accent);
  const { requestShadowUpdate } = useStage();
  const focus = useMemo(() => detailFocus(layout), [layout]);
  // Driven per frame (explodeRef), the layers render assembled and the frame loop places them.
  const rendered = explodeRef ? 0 : explode;

  useExplodeLayers(root, layout, explodeRef);
  useEffect(() => requestShadowUpdate(), [rendered, layout, requestShadowUpdate]);

  const cup = { layout, geometries, driverGeometries: drivers, controlGeometries: controls, materials, grilleMaterial: grille, explode: rendered };
  return (
    <group ref={root} name={PART_NAMES.root}>
      <Headband layout={layout} materials={materials} />
      <Yoke side="left" layout={layout} geometries={yokes} materials={materials} />
      <Yoke side="right" layout={layout} geometries={yokes} materials={materials} />
      <Cup side="left" {...cup} />
      <Cup side="right" {...cup} />
      {params.wired && <Cable layout={layout} materials={materials} />}
      <DetailFocus center={focus.center} size={focus.size} />
    </group>
  );
}
