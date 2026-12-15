import { resolveColorway, type ModelDescriptor } from "@/lib/three/model-descriptor";

import { computeOverEarLayout } from "./over-ear/layout";
import { overEarGeometryPlan } from "./over-ear/geometry-plan";
import { lanternGeometryKey, lanternSteps } from "./portable-speaker/lantern";
import { portableSize } from "./portable-speaker/layout";
import type { GeometryPlanEntry } from "./shared/geometry-prebuild";
import { buildSoundbarGeometries } from "./soundbar/bar-geometry";
import { computeSoundbarLayout, soundbarLayoutKey } from "./soundbar/layout";
import { turntableGeometryPlan } from "./turntable/geometry-plan";
import { computeTurntableLayout } from "./turntable/layout";
import type { ModelDimensions } from "./types";

/**
 * What can be built ahead of a model's mount, for the families whose geometry is worth it: the
 * over-ear (cups split into entries), the turntable, the soundbar (one entry, the record its
 * component takes) and the Calder Lantern (one record, built in steps). Other families and shapes
 * build fast enough when they mount and return no entries; so does a GLB, which arrives built.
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
    case "soundbar": {
      // The same builder and key as soundbar.tsx's useDisposableRecord.
      const layout = computeSoundbarLayout(descriptor.params, dimensions);
      return [{ key: soundbarLayoutKey(layout), build: () => buildSoundbarGeometries(layout) }];
    }
    case "portable-speaker": {
      // As PortableSpeakerModel sizes it and lantern.tsx keys its useDisposableRecord.
      if (descriptor.params.shape !== "lantern") return [];
      const size = portableSize(descriptor.params.shape, dimensions);
      return [{ key: lanternGeometryKey(size, descriptor.params.strap), steps: () => lanternSteps(size) }];
    }
    default:
      return [];
  }
}
