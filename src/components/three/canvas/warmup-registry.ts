import type { Object3D, WebGLRenderer } from "three";

/**
 * What a canvas draws besides its scene, so the boot can compile it before the first frame.
 *
 * WebGLRenderer.compile() only sees the materials of the scene. Anything else a component draws
 * with the renderer (a scene override material, a full-screen pass, objects rendered on their
 * own) gets its shader program on first use, inside a visible frame, where linking stalls the
 * page. Such a component registers a source here; PrecompileScene compiles every source of its
 * renderer with the scene (precompile-scene.tsx).
 */
export interface WarmupSource {
  /**
   * Where the objects are drawn: on the canvas ("screen") or into a render target ("offscreen").
   * Programs differ between the two (a bound target means linear output and no tone mapping), so
   * offscreen sources are compiled with a target bound.
   */
  target: "screen" | "offscreen";
  /**
   * The objects to compile, read at boot (the scene is complete by then). Their materials and the
   * kind of object (instanced or not, with instance colours or not) must be those drawn; only
   * geometry attributes and texture channels matter beyond that, so stand-ins are fine.
   */
  objects: () => Object3D[];
  /**
   * True when the objects are drawn as their own scene (`gl.render(quad, camera)`), so without the
   * stage's lights; false (the default) when they are drawn within the stage's scene.
   */
  standalone?: boolean;
  /** Draws once, during the hidden warm frame, so first-use work happens before anything shows. */
  warm?: () => void;
}

const sources = new WeakMap<WebGLRenderer, Set<WarmupSource>>();
const listeners = new WeakMap<WebGLRenderer, Set<(source: WarmupSource) => void>>();

/** Registers a source with the renderer; returns the function that removes it. */
export function registerWarmup(gl: WebGLRenderer, source: WarmupSource): () => void {
  let set = sources.get(gl);
  if (!set) {
    set = new Set();
    sources.set(gl, set);
  }
  set.add(source);
  listeners.get(gl)?.forEach((listener) => listener(source));
  return () => {
    sources.get(gl)?.delete(source);
  };
}

/** The sources registered with the renderer, in registration order. */
export function warmupSources(gl: WebGLRenderer): WarmupSource[] {
  return [...(sources.get(gl) ?? [])];
}

/** Calls `listener` with every source registered from now on (a source added after the boot). */
export function subscribeWarmups(gl: WebGLRenderer, listener: (source: WarmupSource) => void): () => void {
  let set = listeners.get(gl);
  if (!set) {
    set = new Set();
    listeners.set(gl, set);
  }
  set.add(listener);
  return () => {
    listeners.get(gl)?.delete(listener);
  };
}
