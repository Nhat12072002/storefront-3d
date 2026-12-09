import type { ProductImageView } from "@/lib/product-images";
import type { ModelDescriptor, ProceduralFamily } from "@/lib/three/model-descriptor";

/**
 * What the product page needs to know about the live 3D view before three.js has loaded. This
 * module ships with the page; the viewer itself (viewer-canvas.tsx) downloads when a shopper asks
 * for it, so nothing here may import three.js, React Three Fiber or the model registry.
 */

/**
 * Families withheld from live 3D: their model is not yet good enough to stand beside the stills,
 * which show the product in full. This list is the one switch, read through hasLiveView: the
 * product page offers no 3D view for these families, the live view hands straight back to the
 * stills if it is opened for one anyway, and the home hero keeps its stills. Models carry no
 * marker of their own, so a family under construction belongs here until it is finished. Empty
 * today: every family in the registry is modelled.
 */
export const PLACEHOLDER_FAMILIES: ReadonlySet<ProceduralFamily> = new Set<ProceduralFamily>();

/** True when the product has a model the live view may show (glTF, or a family not withheld). */
export function hasLiveView(model: ModelDescriptor | null): model is ModelDescriptor {
  if (model === null) return false;
  return model.kind === "gltf" || !PLACEHOLDER_FAMILIES.has(model.family);
}

/** Still views the live camera can start from: a detail crop has no whole product to turn. */
export type LiveBaseView = Extract<ProductImageView, "hero" | "angle" | "side">;

export function liveBaseView(view: ProductImageView | null): LiveBaseView {
  return view === "angle" || view === "side" ? view : "hero";
}

/**
 * Why the live view handed the stage back to the stills. "placeholder": the product's family is
 * withheld from 3D (PLACEHOLDER_FAMILIES).
 */
export type LiveViewFailure = "no-webgl" | "context-lost" | "load-error" | "placeholder";

/** Reported by the viewer once its first frame is on screen. */
export interface LiveViewReady {
  /** The model separates into layers (over-ear cups, earbuds and their case). */
  canExplode: boolean;
}
