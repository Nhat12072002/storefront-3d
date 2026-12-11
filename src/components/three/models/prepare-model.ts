import type { ModelDescriptor } from "@/lib/three/model-descriptor";

import type { ModelDimensions } from "./types";

/**
 * Everything a model needs before it can mount without a long task: its textures from the
 * texture worker and its geometry built one piece per idle task. ProductModel waits for it (with
 * `use`) inside the canvas's Suspense, so the shaders compile only once the model is whole.
 *
 * For now nothing is prepared ahead and the model builds both when it mounts, as before. Every
 * call returns one shared, already-resolved promise: React tracks a promise by identity, so `use`
 * suspends on it at most once per page.
 */
const PREPARED: Promise<void> = Promise.resolve();

export function prepareModel(
  descriptor: ModelDescriptor,
  colorKey: string | null | undefined,
  dimensions: string | ModelDimensions | null | undefined,
): Promise<void> {
  void descriptor;
  void colorKey;
  void dimensions;
  return PREPARED;
}

/**
 * The fire-and-forget form, for a stage that is near the viewport but still waiting for a canvas
 * slot: by the time it gets one, its model is ready to mount.
 */
export function preloadModel(
  descriptor: ModelDescriptor,
  colorKey: string | null | undefined,
  dimensions: string | ModelDimensions | null | undefined,
): void {
  void prepareModel(descriptor, colorKey, dimensions);
}
