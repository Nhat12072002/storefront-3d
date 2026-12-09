"use client";

import { useEffect, useMemo } from "react";

import { useColorwayMaterials } from "../materials/use-colorway-materials";
import { useStage } from "../stage/stage-context";
import { carryCaseLayoutKey, computeCarryCaseLayout, type CarryCaseLayout } from "./carry-case/layout";
import { buildShellGeometries } from "./carry-case/shell-geometry";
import { Zip } from "./carry-case/zip";
import { zipFrame } from "./carry-case/zip-frame";
import { DetailFocus } from "./shared/detail-focus";
import { useDisposableRecord } from "./shared/use-disposable";
import { PART_NAMES, type FamilyModelProps } from "./types";

/**
 * Hard case for over-ear headphones at real-world scale, lying closed on the table: two moulded
 * shells covered in nylon, a two-way metal zip round the parting line with a fabric hinge at the
 * back, and a webbing loop on the right side. Params: shape oval (pillow-like shell) / box.
 *
 * Colourway slots: body = the nylon-covered shells; soft = the zip tape and the loop; accent = the
 * teeth, sliders, pulls and stops; detail = the stitching (falls back to the accent colour).
 * Named parts: case-base, case-lid, zip-tape, zip-teeth, zip-pulls, carry-loop.
 */
const FOCUS_SIZE = 0.05;
/** The close-up frames the two pulls, a little below the seam and in front of the case. */
const FOCUS_DROP = 0.007;
const FOCUS_OUT = 0.004;

function detailFocus(layout: CarryCaseLayout) {
  const frame = zipFrame(layout, layout.sliderAngle, layout.splitY - FOCUS_DROP);
  return { center: frame.position.clone().addScaledVector(frame.normal, FOCUS_OUT), size: FOCUS_SIZE };
}

export function CarryCaseModel({ params, colorway, dimensions }: FamilyModelProps<"carry-case">) {
  const layout = useMemo(() => computeCarryCaseLayout(params, dimensions), [params, dimensions]);
  const materials = useColorwayMaterials(colorway);
  const shells = useDisposableRecord(() => buildShellGeometries(layout), carryCaseLayoutKey(layout));
  const { requestShadowUpdate } = useStage();
  const focus = useMemo(() => detailFocus(layout), [layout]);

  useEffect(() => requestShadowUpdate(), [layout, requestShadowUpdate]);

  return (
    <group name={PART_NAMES.root}>
      <mesh name="case-base" geometry={shells.base} material={materials.body} castShadow receiveShadow />
      <mesh name="case-lid" geometry={shells.lid} material={materials.body} castShadow receiveShadow />
      <mesh name="zip-tape" geometry={shells.tape} material={materials.soft} receiveShadow />
      <Zip layout={layout} materials={materials} />
      <DetailFocus center={focus.center} size={focus.size} />
    </group>
  );
}
