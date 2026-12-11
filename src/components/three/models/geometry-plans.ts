import type { ModelDescriptor } from "@/lib/three/model-descriptor";

import { computeOverEarLayout } from "./over-ear/layout";
import { overEarGeometryPlan } from "./over-ear/geometry-plan";
import type { GeometryPlanEntry } from "./shared/geometry-prebuild";
import type { ModelDimensions } from "./types";

/**
 * What can be built ahead of a model's mount, for the families whose geometry is worth it: the
 * over-ear (cups split into entries) and the turntable. Other families build fast enough when
 * they mount and return no entries; so does a GLB, which arrives built.
 */
export function geometryPlan(descriptor: ModelDescriptor, dimensions: ModelDimensions | null): GeometryPlanEntry[] {
  if (descriptor.kind !== "procedural") return [];
  switch (descriptor.family) {
    case "over-ear":
      return overEarGeometryPlan(computeOverEarLayout(descriptor.params, dimensions));
    default:
      return [];
  }
}
