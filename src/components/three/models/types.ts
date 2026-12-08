import type { Colorway, FamilyParams, ProceduralFamily } from "@/lib/three/model-descriptor";

/**
 * Overall size of a product in metres, in the order the catalog lists it (see
 * docs/3D-ASSETS.md for how each family reads the three numbers).
 */
export type ModelDimensions = readonly [number, number, number];

/**
 * Resting pose. `default` stands the product as it is photographed; `flat` lays it down for
 * top-down editorial shots (families without a flat pose ignore it).
 */
export type ModelPose = "default" | "flat";

/** Props every procedural family component accepts. */
export interface FamilyModelProps<F extends ProceduralFamily> {
  params: FamilyParams[F];
  colorway: Colorway;
  /** Real-world size; families fall back to typical sizes for their params. */
  dimensions?: ModelDimensions | null;
  /** 0 = assembled, 1 = every layer separated along its axis. */
  explode?: number;
  pose?: ModelPose;
}

/** Names of the sub-groups models expose (find them with `object.getObjectByName`). */
export const PART_NAMES = {
  root: "product",
  detailFocus: "detail-focus",
} as const;
