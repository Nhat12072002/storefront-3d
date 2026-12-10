"use client";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { GroupMesh } from "../shared/group-mesh";
import { useDisposable } from "../shared/use-disposable";
import { useLedMaterial } from "../shared/use-synced-materials";
import { buildBodyGroups } from "./body-geometry";
import { buildControlGroups } from "./controls-geometry";
import type { FrontControls } from "./front-layout";
import type { AmplifierLayout } from "./layout";
import { useGlowMaterial, usePaintedSteel } from "./use-amplifier-materials";

/** The jewel pilot lamp glows softer than an LED: it is a lamp behind tinted glass. */
const JEWEL_GLOW = 1.4;

/**
 * Knobs and buttons in the accent finish with pointer inlays in the detail colour; sockets, the
 * toggle switch and the lamp bezel in polished steel; lit LEDs in the detail colour.
 */
export function AmplifierControls({ controls, layoutKey, materials }: { controls: FrontControls; layoutKey: string; materials: ColorwayMaterials }) {
  const groups = useDisposable(() => buildControlGroups(controls), `${layoutKey}:controls`);
  const studio = getStudioMaterials();
  const led = useLedMaterial(materials.detail);
  const jewel = useGlowMaterial(materials.detail, JEWEL_GLOW);
  return (
    <group name="controls">
      <GroupMesh geometry={groups.get("knobs")} material={materials.accent} />
      <GroupMesh geometry={groups.get("pointers")} material={materials.detail} shadows={false} />
      <GroupMesh geometry={groups.get("gaps")} material={studio.cavity} shadows={false} />
      <GroupMesh geometry={groups.get("chrome")} material={studio.steel} />
      <GroupMesh geometry={groups.get("litLeds")} material={led} shadows={false} />
      <GroupMesh geometry={groups.get("jewel")} material={jewel} shadows={false} />
    </group>
  );
}

/**
 * Chassis and front panel in the body finish; the integrated amplifier's steel cover is painted
 * in a deeper shade of it. Turned feet in the accent finish stand on soft pads.
 */
export function AmplifierBody({ layout, layoutKey, materials }: { layout: AmplifierLayout; layoutKey: string; materials: ColorwayMaterials }) {
  const groups = useDisposable(() => buildBodyGroups(layout), `${layoutKey}:body`);
  const cover = usePaintedSteel(materials.body);
  const studio = getStudioMaterials();
  return (
    <group name="chassis">
      <GroupMesh geometry={groups.get("panel")} material={materials.body} />
      <GroupMesh geometry={groups.get("chassis")} material={layout.params.style === "integrated" ? cover : materials.body} />
      <GroupMesh geometry={groups.get("vents")} material={studio.cavity} shadows={false} />
      <GroupMesh geometry={groups.get("feet")} material={materials.accent} />
      <GroupMesh geometry={groups.get("pads")} material={materials.soft} />
      <GroupMesh geometry={groups.get("screws")} material={studio.darkMetal} />
    </group>
  );
}
