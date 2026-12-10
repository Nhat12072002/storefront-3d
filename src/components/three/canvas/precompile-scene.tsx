"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useEffectEvent } from "react";
import {
  CubeReflectionMapping,
  CubeRefractionMapping,
  PMREMGenerator,
  WebGLRenderTarget,
  type CubeTexture,
  type Material,
  type Texture,
  type WebGLRenderer,
} from "three";

/**
 * Has the GPU compile every shader of the scene before its first frame, then reports. With
 * KHR_parallel_shader_compile the browser compiles them away from the page: drawing first would
 * hold the main thread until each program has linked (seconds on some Windows drivers, with the
 * page frozen under the shopper's scroll or click). Without the extension every program reads as
 * ready at once, and the first frame compiles as it always did. ManagedCanvas mounts it beside
 * every scene and keeps the canvas paused (frameloop "never") until it reports.
 *
 * It polls the programs itself rather than awaiting `compileAsync`: that promise keeps polling
 * after the canvas has gone, and then throws.
 */

/** How often the compile status is read; the extension answers without waiting. */
const POLL_MS = 16;
/** The first frame is drawn after this long even if a program is still compiling. */
const GIVE_UP_MS = 4000;

interface ProgramState {
  currentProgram?: { isReady: () => boolean };
}

/** The private parts of three's PMREMGenerator the warm-up borrows; checked before use. */
interface PmremInternals {
  _renderCube?: (target: unknown, lod: number, material: Material) => void;
  _compileMaterial?: (material: Material) => void;
}

interface EnvironmentWarmUp {
  materials: Set<Material>;
  release: () => void;
}

function isCubeMap(texture: Texture | null): texture is CubeTexture {
  return texture !== null && (texture.mapping === CubeReflectionMapping || texture.mapping === CubeRefractionMapping);
}

/**
 * Compiles, without drawing, the shaders that turn the studio environment into reflections: they
 * would otherwise compile while the scene compiles, blocking (the GGX filter alone takes most of
 * a second on some drivers). A spare generator runs its usual passes with every draw swapped for
 * a compile; the renderer's own generator then finds the same programs linked and draws at once.
 * Null when there is nothing to warm, or when three's internals no longer fit.
 */
function warmEnvironmentShaders(gl: WebGLRenderer, environment: Texture | null): EnvironmentWarmUp | null {
  if (!isCubeMap(environment)) return null;
  const generator = new PMREMGenerator(gl);
  const internals = generator as unknown as PmremInternals;
  const compileMaterial = internals._compileMaterial?.bind(generator);
  if (typeof internals._renderCube !== "function" || !compileMaterial) {
    generator.dispose();
    return null;
  }

  const materials = new Set<Material>();
  internals._renderCube = (_target, _lod, material) => {
    if (materials.has(material)) return;
    materials.add(material);
    compileMaterial(material);
  };
  // The passes draw into cube targets: compile with a target bound, so the programs match theirs
  // (no tone mapping, linear output).
  const bound = new WebGLRenderTarget(1, 1);
  const previous = gl.getRenderTarget();
  let output: WebGLRenderTarget | null = null;
  try {
    gl.setRenderTarget(bound);
    output = generator.fromCubemap(environment);
  } catch {
    materials.clear();
  } finally {
    gl.setRenderTarget(previous);
  }

  let isReleased = false;
  return {
    materials,
    // Only once the renderer's generator holds the programs: a released program nobody uses is deleted.
    release: () => {
      if (isReleased) return;
      isReleased = true;
      output?.dispose();
      bound.dispose();
      generator.dispose();
    },
  };
}

export function PrecompileScene({ onCompiled }: { onCompiled: () => void }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const reportCompiled = useEffectEvent(onCompiled);

  useEffect(() => {
    const startedAt = performance.now();
    let timer: number | undefined;

    const isLinked = (material: Material) => {
      const program = (gl.properties.get(material) as ProgramState).currentProgram;
      return !program || program.isReady();
    };
    const waitFor = (materials: Set<Material>, then: () => void) => {
      const poll = () => {
        materials.forEach((material) => {
          if (isLinked(material)) materials.delete(material);
        });
        if (materials.size === 0 || performance.now() - startedAt > GIVE_UP_MS) then();
        else timer = window.setTimeout(poll, POLL_MS);
      };
      poll();
    };

    const warmUp = warmEnvironmentShaders(gl, scene.environment);
    const compileScene = () => {
      const materials = new Set<Material>(gl.compile(scene, camera));
      warmUp?.release();
      waitFor(materials, () => reportCompiled());
    };
    if (warmUp) waitFor(warmUp.materials, compileScene);
    else compileScene();

    return () => {
      window.clearTimeout(timer);
      warmUp?.release();
    };
  }, [gl, scene, camera]);

  return null;
}
