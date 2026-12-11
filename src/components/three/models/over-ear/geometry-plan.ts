import type { GeometryPlanEntry } from "../shared/geometry-prebuild";
import type { OverEarLayout } from "./layout";

/**
 * The over-ear geometry that can be built ahead of the model, one entry per piece: each cup
 * geometry, the yokes and the headband, under the keys their components use. Empty for now, so
 * an over-ear model still builds everything when it mounts.
 */
export function overEarGeometryPlan(layout: OverEarLayout): GeometryPlanEntry[] {
  void layout;
  return [];
}
