import { resolveColorway, type ModelDescriptor } from "@/lib/three/model-descriptor";

import { computeOverEarLayout } from "./over-ear/layout";
import { overEarGeometryPlan } from "./over-ear/geometry-plan";
import type { GeometryPlanEntry } from "./shared/geometry-prebuild";
import { turntableGeometryPlan } from "./turntable/geometry-plan";
import { computeTurntableLayout } from "./turntable/layout";
import type { ModelDimensions } from "./types";

/**
 * What can be built ahead of a model's mount, for the families whose geometry is worth it: the
 * over-ear (cups split into entries) and the turntable. Other families build fast enough when
 * they mount and return no entries; so does a GLB, which arrives built.
 *
 * `colorKey` matters where a colourway changes a shape's build (a wood turntable body lays its
 * grain along the plinth); without it the first colourway's pieces are planned.
 */
export function geometryPlan(
  descriptor: ModelDescriptor,
  dimensions: ModelDimensions | null,
  colorKey?: string | null,
): GeometryPlanEntry[] {
  if (descriptor.kind !== "procedural") return [];
  switch (descriptor.family) {
    case "over-ear":
      return overEarGeometryPlan(computeOverEarLayout(descriptor.params, dimensions));
    case "turntable":
      return turntableGeometryPlan(computeTurntableLayout(descriptor.params, dimensions), resolveColorway(descriptor, colorKey));
    default:
      return [];
  }
}
