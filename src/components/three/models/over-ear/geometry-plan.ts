import type { GeometryPlanEntry } from "../shared/geometry-prebuild";
import { buildDriverGeometries, driverGeometryKey } from "../shared/driver";
import { buildCable, cableGeometryKey } from "./cable";
import { buildCupPiece, CUP_PIECES, cupPieceKey } from "./cup-geometry";
import { buildHeadband, headbandGeometryKey } from "./headband";
import type { OverEarLayout } from "./layout";
import { buildYoke, yokeGeometryKey } from "./yoke";

/**
 * The over-ear geometry that can be built ahead of the model, one entry per piece, under the keys
 * its components use and from the same builders: each cup piece (both cups share one build), the
 * driver, the yokes, the headband and, when wired, the cable. The cups were the model's long
 * build; split this way no entry comes near a long task.
 */
export function overEarGeometryPlan(layout: OverEarLayout): GeometryPlanEntry[] {
  const entries: GeometryPlanEntry[] = CUP_PIECES.map((piece) => ({
    key: cupPieceKey(layout, piece),
    build: () => buildCupPiece(layout, piece),
  }));
  entries.push(
    { key: driverGeometryKey(layout.driverRadius), build: () => buildDriverGeometries(layout.driverRadius) },
    { key: yokeGeometryKey(layout), build: () => buildYoke(layout) },
    { key: headbandGeometryKey(layout), build: () => buildHeadband(layout) },
  );
  if (layout.params.wired) entries.push({ key: cableGeometryKey(layout), build: () => buildCable(layout) });
  return entries;
}
