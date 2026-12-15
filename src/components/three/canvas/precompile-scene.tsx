"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useEffectEvent, useRef } from "react";
import {
  BackSide,
  CubeReflectionMapping,
  DoubleSide,
  CubeRefractionMapping,
  PMREMGenerator,
  WebGLRenderTarget,
  type Camera,
  type CubeTexture,
  type Material,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from "three";

import { acquireBootLock } from "./boot-lock";
import { latePrograms } from "./late-programs";
import { shadowDepthProxies, transmissionProxies } from "./shadow-depth-variants";
import { subscribeWarmups, warmupSources, type WarmupSource } from "./warmup-registry";

/**
 * Boots a live stage without a late shader program: every program its frames will use is compiled
 * and linked before the first of them, and the scene's textures are on the GPU, all in slices short
 * enough that the page keeps answering scroll and clicks. ManagedCanvas mounts it beside every
 * scene and keeps the canvas paused (frameloop "never") until it reports.
 *
 * Why so thorough: a program met for the first time inside a frame is linked right there, and on
 * some Windows drivers that holds the main thread for tens of milliseconds per program. Merely
 * compiling the scene (WebGLRenderer.compile) is not enough. It skips what the scene does not hold:
 * the key light's shadow-map depth materials, the contact shadows' override and blur passes. And
 * its programs depend on the render target bound while they compile (linear output and no tone
 * mapping inside a target). Programs it starts but nobody waits for still block on first use:
 * reading a program's uniforms waits for its link. So, in order (one stage at a time, boot-lock.ts):
 *
 * 1. the studio environment's reflection shaders (PMREM), with a target bound, as they draw;
 * 2. texture uploads, one per slice;
 * 3. the scene's programs, object by object, with no target bound (they draw on the canvas);
 * 4. offscreen programs with a 1×1 target bound: shadow-map depth variants and, when something
 *    transmits light, the transmission pre-pass (shadow-depth-variants.ts), and whatever components
 *    registered (warmup-registry.ts);
 * 5. waiting for every program to link (KHR_parallel_shader_compile answers without blocking),
 *    then reading each one's uniforms and attributes, its first-use work, in slices;
 * 6. one hidden warm frame: each registered pass draws once, then the scene. Anything missed
 *    links here, out of sight; in development a warning names it.
 *
 * A new `compileKey` (another colour or finish) runs the gate again, with the last frame left on
 * screen: textures, programs, linking, warm frame. Only new programs cost anything.
 *
 * Each boot and gate leaves `sotto:3d` performance marks (phase "boot" or "gate", then "ready",
 * with the program count) for the perf probe. Without the extension every program reads as ready
 * at once, and linking happens where it always did, in the warm frame.
 */

/** Longest stretch of work before handing the main thread back (a frame's worth, with room for the page's own work). */
const SLICE_MS = 8;
/** How often the link status is read; the extension answers without waiting. */
const POLL_MS = 16;
/** The stage is shown after this long even if a program is still linking. */
const GIVE_UP_MS = 4000;
/** Rendered frames after each boot in which, in development, a new program is reported as late. */
const WATCHED_FRAMES = 10;

const IS_DEVELOPMENT = process.env.NODE_ENV === "development";

/** The parts of three's WebGLProgram the boot uses (isReady is not in the type definitions). */
interface ProgramHandle {
  name: string;
  type?: string;
  cacheKey: string;
  isReady: () => boolean;
  getUniforms: () => unknown;
  getAttributes: () => unknown;
}

/** The private parts of three's PMREMGenerator the warm-up borrows; checked before use. */
interface PmremInternals {
  _renderCube?: (target: unknown, lod: number, material: Material) => void;
  _compileMaterial?: (material: Material) => void;
}

interface EnvironmentWarmUp {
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

  const compiled = new Set<Material>();
  internals._renderCube = (_target, _lod, material) => {
    if (compiled.has(material)) return;
    compiled.add(material);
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
    // Nothing warmed: the renderer's generator compiles as it always did.
  } finally {
    gl.setRenderTarget(previous);
  }

  let isReleased = false;
  return {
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

function programsOf(gl: WebGLRenderer): ProgramHandle[] {
  return (gl.info.programs ?? []) as unknown as ProgramHandle[];
}

function describeProgram(program: ProgramHandle): string {
  return program.name ? `${program.type ?? "program"} "${program.name}"` : (program.type ?? program.cacheKey.slice(0, 48));
}

/** Gives the main thread back: scheduler.yield where the browser has it, else a message round trip (never clamped like a timeout). */
function yieldToMain(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (typeof scheduler?.yield === "function") return scheduler.yield();
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** Programs whose first-use work (uniform and attribute lookups) is done; per page, as programs are. */
const usedPrograms = new WeakSet<ProgramHandle>();

/** Every texture a material samples (its own maps and, for shader materials, its uniforms). */
function collectTextures(material: Material, into: Set<Texture>) {
  const add = (value: unknown) => {
    const texture = value as Texture | null;
    if (texture?.isTexture && !(texture as { isRenderTargetTexture?: boolean }).isRenderTargetTexture && texture.version > 0 && texture.image) {
      into.add(texture);
    }
  };
  for (const value of Object.values(material)) add(value);
  const uniforms = (material as { uniforms?: Record<string, { value: unknown }> }).uniforms;
  if (uniforms) for (const uniform of Object.values(uniforms)) add(uniform?.value);
}

function isDrawable(object: Object3D): boolean {
  const flags = object as Object3D & { isMesh?: boolean; isLine?: boolean; isPoints?: boolean; isSprite?: boolean };
  return Boolean(flags.isMesh || flags.isLine || flags.isPoints || flags.isSprite);
}

function materialsOf(object: Object3D): Material[] {
  const material = (object as Object3D & { material?: Material | Material[] }).material;
  if (!material) return [];
  return Array.isArray(material) ? material : [material];
}

interface BootContext {
  gl: WebGLRenderer;
  scene: Scene;
  camera: Camera;
  stage: string;
  /** Stand-ins for shadow-map depth programs, kept (and their programs alive) for the canvas's life. */
  depthProxies: Map<string, Object3D>;
  isCancelled: () => boolean;
}

/** False when the boot should stop: unmounted, replaced by a newer one, or the context is gone. */
function isLive(context: BootContext): boolean {
  return !context.isCancelled() && !context.gl.getContext().isContextLost();
}

/** Runs `work` on every item, yielding between slices; false when the boot was abandoned meanwhile. */
async function sliced<T>(context: BootContext, items: Iterable<T>, work: (item: T) => void): Promise<boolean> {
  let sliceStart = performance.now();
  for (const item of items) {
    if (performance.now() - sliceStart >= SLICE_MS) {
      await yieldToMain();
      if (!isLive(context)) return false;
      sliceStart = performance.now();
    }
    work(item);
  }
  return true;
}

function mark(context: BootContext, phase: string) {
  performance.mark("sotto:3d", { detail: { stage: context.stage, phase, programs: programsOf(context.gl).length } });
}

/** Compiles `objects` as drawn on the canvas or into a target, within the stage's lights or on their own. */
function compileObjects(context: BootContext, objects: readonly Object3D[], standalone: boolean) {
  const { gl, scene, camera } = context;
  for (const object of objects) {
    if (standalone) gl.compile(object, camera);
    else gl.compile(object, camera, scene);
  }
}

/** Compiles a double-sided material's back-face variant, as the transmission pre-pass draws it. */
function compileBackFaces(context: BootContext, object: Object3D) {
  const material = (object as Object3D & { material: Material }).material;
  // Exactly what three does around that draw: the version bump makes the next frame pick the
  // double-sided program again (already compiled with the scene).
  material.side = BackSide;
  material.needsUpdate = true;
  try {
    compileObjects(context, [object], false);
  } finally {
    material.side = DoubleSide;
    material.needsUpdate = true;
  }
}

/**
 * Programs drawn into render targets: the key light's shadow-map depth variants, the transmission
 * pre-pass and the registered offscreen sources. Runs with a 1×1 target bound, which is all a
 * program key reads of it. Screen sources compile with no target.
 */
async function compileOffscreen(context: BootContext, sources: readonly WarmupSource[]): Promise<boolean> {
  const { gl, scene } = context;
  const target = new WebGLRenderTarget(1, 1);
  const previous = gl.getRenderTarget();
  try {
    const batches: Array<{ objects: Object3D[]; standalone: boolean; offscreen: boolean; backFaces?: boolean }> = [];
    if (gl.shadowMap.enabled) {
      // The shadow pass draws with the stage's lights but an empty scene (no fog, no environment);
      // no stage has fog, and depth materials never read the environment, so the keys match.
      const fresh = shadowDepthProxies(scene, gl.shadowMap.type).filter((proxy) => !context.depthProxies.has(proxy.userData.variant as string));
      fresh.forEach((proxy) => context.depthProxies.set(proxy.userData.variant as string, proxy));
      batches.push({ objects: fresh, standalone: false, offscreen: true });
    }
    // Stand-ins of the scene's own materials: the materials hold the programs, nothing to keep.
    const transmission = transmissionProxies(scene);
    batches.push({ objects: transmission.opaque, standalone: false, offscreen: true });
    batches.push({ objects: transmission.backFaces, standalone: false, offscreen: true, backFaces: true });
    for (const source of sources) batches.push({ objects: source.objects(), standalone: source.standalone === true, offscreen: source.target === "offscreen" });

    for (const batch of batches) {
      const isDone = await sliced(context, batch.objects, (object) => {
        gl.setRenderTarget(batch.offscreen ? target : null);
        if (batch.backFaces) compileBackFaces(context, object);
        else compileObjects(context, [object], batch.standalone);
      });
      if (!isDone) return false;
    }
    return true;
  } finally {
    gl.setRenderTarget(previous);
    target.dispose();
  }
}

/** Waits until every program of the renderer has linked, doing each one's first-use work as it does. */
async function settlePrograms(context: BootContext, startedAt: number): Promise<boolean> {
  for (;;) {
    const pending = programsOf(context.gl).filter((program) => !usedPrograms.has(program));
    const linked = pending.filter((program) => program.isReady());
    const isDone = await sliced(context, linked, (program) => {
      program.getUniforms();
      program.getAttributes();
      usedPrograms.add(program);
    });
    if (!isDone) return false;
    if (linked.length === pending.length || performance.now() - startedAt > GIVE_UP_MS) return true;
    await wait(POLL_MS);
    if (!isLive(context)) return false;
  }
}

/** Steps 1 to 6 of the boot (see the top of this file). Resolves true when the stage may show. */
async function boot(context: BootContext, isGate: boolean): Promise<boolean> {
  const { gl, scene, camera } = context;
  const release = await acquireBootLock();
  let environment: EnvironmentWarmUp | null = null;
  try {
    if (!isLive(context)) return false;
    const startedAt = performance.now();
    mark(context, isGate ? "gate" : "boot");

    if (!isGate) {
      environment = warmEnvironmentShaders(gl, scene.environment);
      if (environment && !(await settlePrograms(context, startedAt))) return false;
    }

    const textures = new Set<Texture>();
    const drawables: Object3D[] = [];
    scene.traverse((object) => {
      if (!isDrawable(object)) return;
      drawables.push(object);
      materialsOf(object).forEach((material) => collectTextures(material, textures));
    });
    if (!(await sliced(context, textures, (texture) => gl.initTexture(texture)))) return false;

    gl.setRenderTarget(null);
    if (!(await sliced(context, drawables, (object) => gl.compile(object, camera, scene)))) return false;
    // The renderer's own generator now holds the reflection programs (the first compile built the environment).
    environment?.release();

    const sources = warmupSources(gl);
    const screenSources = sources.filter((source) => source.target === "screen");
    for (const source of screenSources) compileObjects(context, source.objects(), source.standalone === true);
    if (!(await compileOffscreen(context, sources.filter((source) => source.target === "offscreen")))) return false;

    if (!(await settlePrograms(context, startedAt))) return false;

    // The warm frame: drawn while the stage is still hidden (or, behind a gate, over its last frame).
    const before = new Set(programsOf(gl));
    sources.forEach((source) => source.warm?.());
    gl.setRenderTarget(null);
    gl.render(scene, camera);
    if (IS_DEVELOPMENT) {
      const late = latePrograms(programsOf(gl), before);
      if (late.length > 0) {
        console.warn(`[3d] ${context.stage}: ${late.length} shader program(s) linked in the warm frame, not compiled ahead:`, late.map(describeProgram));
      }
    }
    mark(context, "ready");
    return true;
  } finally {
    environment?.release();
    release();
  }
}

export interface PrecompileSceneProps {
  /** Name of the stage in the sotto:3d marks and development warnings. */
  stage: string;
  /** A new key runs the compile gate again (see the top of this file). */
  compileKey: string;
  /** The stage may draw: every program for `compileKey` is linked. */
  onCompiled: (compileKey: string) => void;
}

export function PrecompileScene({ stage, compileKey, onCompiled }: PrecompileSceneProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const reportCompiled = useEffectEvent(onCompiled);
  const depthProxies = useRef<Map<string, Object3D> | null>(null);
  const bootedKey = useRef<string | null>(null);
  // Development: programs present when the stage last became ready, and frames left to watch.
  const watch = useRef<{ programs: Set<ProgramHandle>; frames: number } | null>(null);

  useEffect(() => {
    const proxies = (depthProxies.current ??= new Map());
    return () => {
      // Only the stand-in depth materials made here: a custom depth material belongs to its mesh.
      proxies.forEach((proxy) => materialsOf(proxy).forEach((material) => material.userData.isWarmUpStandIn === true && material.dispose()));
      proxies.clear();
    };
  }, []);

  useEffect(() => {
    let isCancelled = false;
    const context: BootContext = {
      gl,
      scene,
      camera,
      stage,
      depthProxies: (depthProxies.current ??= new Map()),
      isCancelled: () => isCancelled,
    };
    const isGate = bootedKey.current !== null;
    boot(context, isGate)
      .catch((error: unknown) => {
        // A boot that fails half way still lets the stage try to draw: a real fault then reaches
        // the error boundary from the frame itself.
        if (IS_DEVELOPMENT) console.warn(`[3d] ${stage}: the boot stopped early.`, error);
        return !isCancelled;
      })
      .then((isReady) => {
        if (!isReady || isCancelled) return;
        bootedKey.current = compileKey;
        if (IS_DEVELOPMENT) watch.current = { programs: new Set(programsOf(gl)), frames: WATCHED_FRAMES };
        reportCompiled(compileKey);
      });
    return () => {
      isCancelled = true;
    };
  }, [gl, scene, camera, stage, compileKey]);

  // A component that registers after the boot (new shadow maps for another quality tier) is
  // compiled at once, while the material it replaces still holds the same programs.
  useEffect(
    () =>
      subscribeWarmups(gl, (source) => {
        if (bootedKey.current === null) return;
        const previous = gl.getRenderTarget();
        const target = source.target === "offscreen" ? new WebGLRenderTarget(1, 1) : null;
        try {
          gl.setRenderTarget(target);
          for (const object of source.objects()) {
            if (source.standalone) gl.compile(object, camera);
            else gl.compile(object, camera, scene);
          }
        } finally {
          gl.setRenderTarget(previous);
          target?.dispose();
        }
      }),
    [gl, scene, camera],
  );

  useFrame(() => {
    const watched = watch.current;
    if (!IS_DEVELOPMENT || !watched) return;
    // Programs made by the previous frame's render show up here.
    const late = latePrograms(programsOf(gl), watched.programs);
    if (late.length > 0) {
      late.forEach((program) => watched.programs.add(program));
      console.warn(`[3d] ${stage}: ${late.length} shader program(s) linked after the stage was ready:`, late.map(describeProgram));
    }
    watched.frames -= 1;
    if (watched.frames < 0) watch.current = null;
  });

  return null;
}
