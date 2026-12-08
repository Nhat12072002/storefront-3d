"use client";

import { useEffect, useMemo } from "react";
import { MathUtils, Vector3 } from "three";

import { useColorwayMaterials } from "../materials/use-colorway-materials";
import { useStage } from "../stage/stage-context";
import { Bud } from "./earbuds/bud";
import { buildBudGeometries, type BudGeometries } from "./earbuds/bud-geometry";
import { EarbudsCase } from "./earbuds/case";
import { computeEarbudsLayout, type BudStyle, type EarbudsLayout } from "./earbuds/layout";
import { DetailFocus } from "./shared/detail-focus";
import { useDisposable } from "./shared/use-disposable";
import { useSiliconeMaterial } from "./shared/use-synced-materials";
import { PART_NAMES, type FamilyModelProps } from "./types";

/**
 * True-wireless earbuds with their charging case, at real-world scale.
 * Params: style stem / bean / sport-hook, caseShape pill / pebble / square, caseOpen.
 *
 * Open (the default): the lid stands open, the left bud sits in its well and the right bud lies in
 * front of the case (sport-hook buds both lie in front). Closed: the case alone.
 * Explode lifts the seated bud out of the case, opens the lid further and slides the ear tips off.
 * Named parts: case, case-base, case-lid, case-hinge, bud-left, bud-right, tip-left, tip-right,
 * hook-left, hook-right.
 */
const SEATED_LIFT = 0.034;

function useBudGeometries(style: BudStyle): BudGeometries {
  return useDisposable(() => {
    const parts = buildBudGeometries(style);
    const dispose = () => [parts.shell, parts.tip, parts.bore, parts.trim, parts.mic, parts.hook].forEach((part) => part?.dispose());
    return { ...parts, dispose };
  }, `bud:${style}`);
}

const FOCUS_SIZE: Record<BudStyle, number> = { stem: 0.026, bean: 0.03, "sport-hook": 0.042 };
/** Height of a resting bud's focus centre and its shift toward the case, as shares of the focus size. */
const RESTING_FOCUS_RISE = 0.42;
const RESTING_FOCUS_SETBACK = 0.3;

function detailFocus(layout: EarbudsLayout): { center: Vector3; size: number } {
  const { seated, beside } = layout;
  if (seated) {
    const [x, y, z] = seated.position;
    return { center: new Vector3(x, y + 0.004, z + 0.002), size: FOCUS_SIZE[layout.params.style] };
  }
  const resting = beside.find((entry) => entry.side === "right") ?? beside[0];
  if (resting) {
    const [x, , z] = resting.placement.position;
    const size = FOCUS_SIZE[layout.params.style];
    // The box stands on the table and leans back toward the case, so the close-up shows the bud
    // against the case instead of an empty strip of table in front of it.
    return { center: new Vector3(x, size * RESTING_FOCUS_RISE, z - size * RESTING_FOCUS_SETBACK), size };
  }
  // Closed case: the lid seam and the status light.
  return { center: new Vector3(0, layout.case.splitY - 0.004, layout.case.depth / 2), size: layout.case.height * 0.6 };
}

export function EarbudsModel({ params, colorway, dimensions, explode = 0 }: FamilyModelProps<"earbuds">) {
  const layout = useMemo(() => computeEarbudsLayout(params, dimensions), [params, dimensions]);
  const materials = useColorwayMaterials(colorway);
  const silicone = useSiliconeMaterial(materials.soft);
  const buds = useBudGeometries(params.style);
  const { requestShadowUpdate } = useStage();
  const focus = useMemo(() => detailFocus(layout), [layout]);
  const lift = SEATED_LIFT * MathUtils.smootherstep(explode, 0, 0.7);

  useEffect(() => requestShadowUpdate(), [explode, layout, requestShadowUpdate]);

  return (
    <group name={PART_NAMES.root}>
      <EarbudsCase layout={layout} materials={materials} explode={explode} />
      {layout.seated && (
        <Bud side="left" geometries={buds} placement={layout.seated} isResting={false} materials={materials} silicone={silicone} lift={lift} explode={explode} />
      )}
      {layout.beside.map(({ side, placement }) => (
        <Bud key={side} side={side} geometries={buds} placement={placement} isResting materials={materials} silicone={silicone} lift={0} explode={explode} />
      ))}
      <DetailFocus center={focus.center} size={focus.size} />
    </group>
  );
}
