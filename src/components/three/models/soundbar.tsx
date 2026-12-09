"use client";

import { useEffect, useMemo } from "react";
import { Vector3 } from "three";

import { createGrilleMaterial, getStudioMaterials } from "../materials/studio-materials";
import { useColorwayMaterials } from "../materials/use-colorway-materials";
import { useStage } from "../stage/stage-context";
import { DetailFocus } from "./shared/detail-focus";
import { useDisposable, useDisposableRecord } from "./shared/use-disposable";
import { useLedMaterial } from "./shared/use-synced-materials";
import { buildSoundbarGeometries } from "./soundbar/bar-geometry";
import { useClothMaterial } from "./soundbar/cloth";
import { computeSoundbarLayout, soundbarLayoutKey, type SoundbarLayout } from "./soundbar/layout";
import { PART_NAMES, type FamilyModelProps } from "./types";

/**
 * Soundbar at real-world scale: a low bar wrapped in cloth (or, with `fabric: false`, a
 * perforated metal grille) between two milled aluminium end caps, with touch marks and a status
 * light on the top deck and two rubber strips underneath. Params: length compact / full, fabric.
 *
 * Colourway slots: body = the bar's shell (top deck, back, underside); soft = the cloth (a melange
 * wool weave in the soft colour, see soundbar/cloth); accent =
 * the end caps and the metal grille; detail = the touch marks and the status light.
 * Named parts: body, wrap, end-caps, side-covers, controls, status-light, feet.
 */
const FOCUS_SIZE_SHARE = 1.05;
/** The close-up looks at the right end cap and the first centimetres of cloth beside it. */
const FOCUS_INSET = 0.6;
const FOCUS_FORWARD = 0.12;

function detailFocus(layout: SoundbarLayout) {
  const center = new Vector3(layout.length / 2 - layout.capThickness * FOCUS_INSET, layout.centerY, layout.depth * FOCUS_FORWARD);
  return { center, size: layout.depth * FOCUS_SIZE_SHARE };
}

export function SoundbarModel({ params, colorway, dimensions }: FamilyModelProps<"soundbar">) {
  const layout = useMemo(() => computeSoundbarLayout(params, dimensions), [params, dimensions]);
  const materials = useColorwayMaterials(colorway);
  const geometries = useDisposableRecord(() => buildSoundbarGeometries(layout), soundbarLayoutKey(layout));
  const grille = useDisposable(() => createGrilleMaterial(colorway.accent), `grille:${colorway.accent}`);
  const led = useLedMaterial(materials.detail);
  const cloth = useClothMaterial(materials.soft);
  const studio = getStudioMaterials();
  const { requestShadowUpdate } = useStage();
  const focus = useMemo(() => detailFocus(layout), [layout]);

  useEffect(() => requestShadowUpdate(), [layout, requestShadowUpdate]);

  return (
    <group name={PART_NAMES.root}>
      <group position-y={layout.centerY}>
        <mesh name="body" geometry={geometries.body} material={materials.body} castShadow receiveShadow />
        <mesh name="wrap" geometry={geometries.wrap} material={params.fabric ? cloth : grille} castShadow receiveShadow />
        <mesh name="end-caps" geometry={geometries.caps} material={materials.accent} castShadow receiveShadow />
        <mesh name="side-covers" geometry={geometries.covers} material={grille} receiveShadow />
        <mesh name="controls" geometry={geometries.touch} material={materials.detail} receiveShadow />
        <mesh name="status-light" geometry={geometries.light} material={led} />
        <mesh name="feet" geometry={geometries.feet} material={studio.rubber} castShadow receiveShadow />
      </group>
      <DetailFocus center={focus.center} size={focus.size} />
    </group>
  );
}
