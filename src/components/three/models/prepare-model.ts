import type { ModelDescriptor } from "@/lib/three/model-descriptor";

import { prewarmTextures } from "../materials/texture-prewarm";
import { parseDimensions } from "./dimensions";
import { isGeometryAvailable, prebuildGeometry } from "./shared/geometry-prebuild";
import type { ModelDimensions } from "./types";

/**
 * Everything a model needs before it can mount without a long task: its textures from the
 * texture worker and its geometry built one piece per idle task. ProductModel waits for it (with
 * `use`) inside the canvas's Suspense, so the shaders compile only once the model is whole.
 *
 * - One promise per model, colourway and size, so `use` sees the same promise on every render;
 *   once it has resolved it is marked fulfilled, and a model mounting after that does not suspend.
 * - A preparation is spent once its prebuilt pieces are gone (taken by a model that has since
 *   unmounted, or expired) and no mounted model holds it: the next call prepares again, so a stage
 *   that mounts again (a reopened viewer, a route shown again) is prepared like the first time.
 * - It never rejects: preparing only moves work off the mount. If it fails, the model builds what
 *   is missing as it mounts, as it always did.
 *
 * Free of three.js until used: the plans (recipes, geometry builders) are imported on the first
 * call, so a stage can preload its model from a client island outside its canvas chunk.
 */

/** React reads a promise marked this way without suspending. */
type TrackedPromise = Promise<void> & { status?: "fulfilled"; value?: undefined };

interface Preparation {
  promise: TrackedPromise;
  isSettled: boolean;
  /** The geometry plan's keys, once planned. */
  geometryKeys: readonly string[];
  /** Mounted models showing this preparation. */
  holds: number;
}

const preparations = new Map<string, Preparation>();
const byPromise = new WeakMap<Promise<void>, Preparation>();

export function prepareModel(
  descriptor: ModelDescriptor,
  colorKey: string | null | undefined,
  dimensions: string | ModelDimensions | null | undefined,
): Promise<void> {
  const size = toDimensions(dimensions);
  const key = JSON.stringify([descriptor, colorKey ?? null, size]);
  const current = preparations.get(key);
  if (current && !isSpent(current)) return current.promise;

  const preparation: Preparation = { promise: Promise.resolve(), isSettled: false, geometryKeys: [], holds: 0 };
  const promise: TrackedPromise = prepare(descriptor, colorKey, size, preparation);
  void promise.then(() => {
    promise.status = "fulfilled";
    promise.value = undefined;
    preparation.isSettled = true;
  });
  preparation.promise = promise;
  preparations.set(key, preparation);
  byPromise.set(promise, preparation);
  return promise;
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

/**
 * A mounted model shows the preparation `prepareModel` returned: it stays current while held, so
 * the model's later renders get the same promise and never suspend again. Returns the release.
 */
export function holdPreparedModel(promise: Promise<void>): () => void {
  const preparation = byPromise.get(promise);
  if (!preparation) return () => {};
  preparation.holds += 1;
  return () => {
    preparation.holds -= 1;
  };
}

function toDimensions(value: string | ModelDimensions | null | undefined): ModelDimensions | null {
  if (!value) return null;
  return typeof value === "string" ? parseDimensions(value) : value;
}

function isSpent(preparation: Preparation): boolean {
  return preparation.isSettled && preparation.holds === 0 && preparation.geometryKeys.some((key) => !isGeometryAvailable(key));
}

async function prepare(
  descriptor: ModelDescriptor,
  colorKey: string | null | undefined,
  size: ModelDimensions | null,
  preparation: Preparation,
): Promise<void> {
  try {
    const [{ texturePlan }, { geometryPlan }] = await Promise.all([import("../materials/texture-plan"), import("./geometry-plans")]);
    const entries = geometryPlan(descriptor, size, colorKey);
    preparation.geometryKeys = entries.map((entry) => entry.key);
    await Promise.all([prewarmTextures(texturePlan(descriptor, colorKey)), prebuildGeometry(entries)]);
  } catch (error) {
    if (process.env.NODE_ENV !== "production") console.warn("[prepare] the model could not be prepared ahead; it builds as it mounts", error);
  }
}
