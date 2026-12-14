import type { Colorway } from "@/lib/three/model-descriptor";

import type { GeometryPlanEntry } from "../shared/geometry-prebuild";
import { beltDriveGeometryKey, buildBeltDrive } from "./belt-drive";
import { buildControls, controlsGeometryKey } from "./controls";
import { buildDustCover, dustCoverGeometryKey } from "./dust-cover";
import type { TurntableLayout } from "./layout";
import { buildPlatterSet, platterGeometryKey } from "./platter";
import { buildPlinthSet, plinthGeometryKey } from "./plinth";
import { tonearmGeometryKey, tonearmGroupSteps } from "./tonearm";

/**
 * A turntable's geometry, one entry per component that builds some, under the keys those
 * components use and from the same builders, so a prebuilt piece is exactly what the component
 * would have built. The arm is the largest (up to 70 ms in one go), so it is built in steps.
 */
export function turntableGeometryPlan(layout: TurntableLayout, colorway: Colorway): GeometryPlanEntry[] {
  // As TurntableModel decides it: a wood body lays its grain along the plinth.
  const grain = colorway.bodyFinish === "wood";
  const entries: GeometryPlanEntry[] = [
    { key: tonearmGeometryKey(layout), steps: () => tonearmGroupSteps(layout) },
    { key: platterGeometryKey(layout), build: () => buildPlatterSet(layout) },
    { key: plinthGeometryKey(layout, grain), build: () => buildPlinthSet(layout, grain) },
    { key: controlsGeometryKey(layout), build: () => buildControls(layout) },
  ];
  if (layout.params.drive === "belt") entries.push({ key: beltDriveGeometryKey(layout), build: () => buildBeltDrive(layout) });
  const { lidHeight } = layout;
  if (lidHeight !== null) entries.push({ key: dustCoverGeometryKey(layout, lidHeight), build: () => buildDustCover(layout, lidHeight) });
  return entries;
}
