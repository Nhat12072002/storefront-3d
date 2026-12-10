"use client";

import { useEffect, useMemo } from "react";
import { Vector3 } from "three";

import { useColorwayMaterials } from "../materials/use-colorway-materials";
import { useStage } from "../stage/stage-context";
import { DetailFocus } from "./shared/detail-focus";
import { BeltDrive } from "./turntable/belt-drive";
import { Controls } from "./turntable/controls";
import { DustCover } from "./turntable/dust-cover";
import { armToWorld, computeTurntableLayout, type TurntableLayout } from "./turntable/layout";
import { Platter } from "./turntable/platter";
import { Plinth } from "./turntable/plinth";
import { Tonearm } from "./turntable/tonearm";
import { PART_NAMES, type FamilyModelProps } from "./types";

/**
 * Turntables at real-world scale: plinth slab / rounded, drive belt / direct, dust cover, record.
 *
 * - slab + belt (Okuri TT-1): a solid slab on turned feet, an aluminium platter driven round its
 *   rim by a round belt from a free-standing motor pod, a felt mat and a straight arm.
 * - rounded + direct (Okuri TT-D): a cast plinth on sprung feet, a direct-drive platter with strobe
 *   dots, a rubber mat, an S-shaped arm with a detachable headshell and a smoked acrylic lid.
 * The arm is parked on its rest. Colourway: body = plinth (and the direct deck's platter), accent =
 * platter or strobe dots, arm, feet, keys; soft = mat; detail = record label, cartridge, lights.
 *
 * Named parts: plinth, feet, platter, mat, record, motor, tonearm, controls, lid, hinges.
 */
const FOCUS_SIZE = 0.085;

/** The parked headshell and cartridge beside the record's edge, with the arm rest. */
function detailFocus(layout: TurntableLayout): { center: Vector3; size: number } {
  const { arm } = layout;
  const [x, y, z] = armToWorld(arm, layout.plinthTop, 0.004, arm.recordY + 0.006, arm.effectiveLength - 0.022);
  return { center: new Vector3(x, y, z), size: FOCUS_SIZE };
}

export function TurntableModel({ params, colorway, dimensions }: FamilyModelProps<"turntable">) {
  const layout = useMemo(() => computeTurntableLayout(params, dimensions), [params, dimensions]);
  const materials = useColorwayMaterials(colorway);
  const { requestShadowUpdate } = useStage();
  const focus = useMemo(() => detailFocus(layout), [layout]);

  useEffect(() => requestShadowUpdate(), [layout, requestShadowUpdate]);

  return (
    <group name={PART_NAMES.root}>
      <Plinth layout={layout} materials={materials} grain={colorway.bodyFinish === "wood"} />
      <Platter layout={layout} materials={materials} />
      {params.drive === "belt" && <BeltDrive layout={layout} materials={materials} />}
      <Tonearm layout={layout} materials={materials} />
      <Controls layout={layout} materials={materials} />
      {layout.lidHeight !== null && <DustCover layout={layout} height={layout.lidHeight} />}
      <DetailFocus center={focus.center} size={focus.size} />
    </group>
  );
}
