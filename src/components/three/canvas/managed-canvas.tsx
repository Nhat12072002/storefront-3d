"use client";

import { Canvas, unmountComponentAtNode, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NeutralToneMapping, PCFShadowMap, SRGBColorSpace } from "three";

import { AdaptiveDpr } from "./adaptive-dpr";
import { CanvasRuntimeContext, type CanvasRuntime } from "./canvas-runtime";
import { PrecompileScene } from "./precompile-scene";
import { ThreeErrorBoundary } from "./three-error-boundary";
import type { StageFailure } from "./use-live-stage";
import type { StageQuality } from "./use-stage-quality";

/**
 * The one way a live stage mounts WebGL. It owns the policies every 3D surface shares:
 *
 * - frameloop "demand": nothing renders unless something asks (a camera move, a colour fade);
 *   "never" while the stage is offscreen, so a paused canvas costs no GPU time at all.
 * - no frame before every shader program the stage draws has linked (PrecompileScene), so
 *   mounting a stage never freezes the page while its programs link. One stage boots at a time.
 * - the compile gate: a new `compileKey` (another colour or finish) holds the frames, the last
 *   one staying on screen, until the programs it brings have linked too.
 * - the device pixel ratio is clamped to the stage's quality tier (and, on request, lowered while
 *   frames run slow: AdaptiveDpr).
 * - a lost WebGL context or an error anywhere in the scene reports a failure; the stage then
 *   unmounts the canvas and keeps its still.
 * - unmounting disposes the renderer and releases the context (React Three Fiber does it). That
 *   release is never reported as a failure, so a stage that scrolls far away or closes goes live
 *   again on its return.
 * - a route hidden in <Activity> keeps its DOM, and React Three Fiber keeps its root alive there
 *   on purpose. The canvas would hold a WebGL context nobody counts (its slot is given back with
 *   the route's effects). So hiding tears the root down (context, programs, textures); showing the
 *   route again mounts a fresh canvas, which boots behind the stage's still.
 *
 * Same renderer settings as the image pipeline (render-scene), so a live view and its still match.
 */

/** Same tone mapping and colour space as the still renders and the calibration board. */
const GL_OPTIONS = {
  alpha: true,
  antialias: true,
  powerPreference: "high-performance",
  toneMapping: NeutralToneMapping,
  outputColorSpace: SRGBColorSpace,
} as const;

const SHADOW_OPTIONS = { enabled: true, type: PCFShadowMap } as const;
/** The canvas resizes with its box only; Lenis scroll never needs a re-measure. */
const RESIZE_OPTIONS = { scroll: false, debounce: { scroll: 0, resize: 120 } } as const;

export interface ManagedCanvasProps {
  /** On screen: render on demand. Offscreen: paused. */
  isActive: boolean;
  quality: StageQuality;
  /** Initial camera; scenes frame it themselves once the model is measured. */
  fov: number;
  onFailure: (failure: StageFailure) => void;
  /**
   * Whatever decides the scene's shader programs beyond its first mount, typically the colour key:
   * a change holds the frames (the last one stays on screen) until the new programs have linked.
   */
  compileKey?: string;
  /** Name of the stage in the `sotto:3d` performance marks and in development warnings. */
  stage?: string;
  /** Lower the pixel ratio within the quality tier while frames run slow (AdaptiveDpr). */
  adaptiveDpr?: boolean;
  /** Classes of the canvas wrapper, which fills its positioned parent. */
  className?: string;
  children: ReactNode;
}

/** Draws one frame when the canvas comes back on screen (demand mode would otherwise wait). */
function ResumeOnActivate({ isActive }: { isActive: boolean }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (isActive) invalidate();
  }, [isActive, invalidate]);
  return null;
}

export function ManagedCanvas({
  isActive,
  quality,
  fov,
  onFailure,
  compileKey = "",
  stage = "stage",
  adaptiveDpr = false,
  className,
  children,
}: ManagedCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // A new camera object on every render would make React Three Fiber re-apply it mid-animation.
  const camera = useMemo(() => ({ fov, near: 0.01, far: 20, position: [0, 0.1, 1] as [number, number, number] }), [fov]);
  const failureRef = useRef(onFailure);
  // Each canvas element the stage mounts; a new one after its route was hidden and shown again.
  const [generation, setGeneration] = useState(0);
  const [compiled, setCompiled] = useState<{ generation: number; key: string } | null>(null);
  const handleCompiled = useCallback((key: string) => setCompiled({ generation, key }), [generation]);
  const isCompiled = compiled?.generation === generation && compiled.key === compileKey;
  const isRendering = isActive && isCompiled;
  const runtime = useMemo<CanvasRuntime>(() => ({ compileKey, isActive: isRendering }), [compileKey, isRendering]);
  const releaseTimer = useRef<number | undefined>(undefined);
  const isReleased = useRef(false);
  // React Three Fiber re-applies the `dpr` prop on every render, so the adaptive cap lives here.
  const [dprCap, setDprCap] = useState<number | null>(null);
  const dpr = useMemo<[number, number]>(
    () => (dprCap === null ? quality.dpr : [Math.min(quality.dpr[0], dprCap), Math.min(quality.dpr[1], dprCap)]),
    [quality.dpr, dprCap],
  );

  useEffect(() => {
    failureRef.current = onFailure;
  }, [onFailure]);

  // Only a loss nobody asked for is a failure. React Three Fiber forces one itself when the canvas
  // goes: <Canvas> starts that teardown from an insertion-effect cleanup and the browser fires
  // the event a task or two later, often before React gets to passive cleanups. A layout cleanup
  // runs while the canvas is being removed, parent first (ahead of Canvas's own cleanup), and also
  // when <Activity> hides the route, so the listener is always gone before that event arrives.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleLost = () => failureRef.current("context-lost");
    canvas.addEventListener("webglcontextlost", handleLost);
    return () => canvas.removeEventListener("webglcontextlost", handleLost);
  }, [generation]);

  // Hidden in <Activity> (this cleanup runs, the canvas stays in the document): a task later the
  // root goes, which releases the context, so a hidden route holds no GPU memory. The delay lets
  // Strict Mode's replay of effects (cleanup, then setup at once) pass without a teardown. Removed
  // for good (the canvas has left the document): React Three Fiber releases everything itself.
  //
  // Shown again: <Canvas> still holds the root it had, now torn down, and has already re-run its
  // own layout effect on it (which only fails a promise). This parent effect runs right after
  // and, being a layout effect, re-renders before anything paints or that promise settles: the
  // new key mounts a fresh canvas and drops the old one with its stale root.
  useLayoutEffect(() => {
    window.clearTimeout(releaseTimer.current);
    if (isReleased.current) {
      isReleased.current = false;
      setGeneration((current) => current + 1);
      return;
    }
    const canvas = canvasRef.current;
    return () => {
      releaseTimer.current = window.setTimeout(() => {
        if (!canvas?.isConnected) return;
        isReleased.current = true;
        unmountComponentAtNode(canvas);
      }, 0);
    };
  }, [generation]);

  return (
    <ThreeErrorBoundary fallback={null} onError={() => failureRef.current("load-error")}>
      <Canvas
        key={generation}
        ref={canvasRef}
        aria-hidden="true"
        frameloop={isRendering ? "demand" : "never"}
        dpr={dpr}
        gl={GL_OPTIONS}
        shadows={SHADOW_OPTIONS}
        resize={RESIZE_OPTIONS}
        camera={camera}
        className={className}
      >
        <CanvasRuntimeContext value={runtime}>
          <ResumeOnActivate isActive={isRendering} />
          {adaptiveDpr ? <AdaptiveDpr cap={dprCap} onCapChange={setDprCap} /> : null}
          {/* After the scene, in its boundary: it compiles once the whole scene exists (a model still loading suspends both). */}
          <Suspense fallback={null}>
            {children}
            <PrecompileScene stage={stage} compileKey={compileKey} onCompiled={handleCompiled} />
          </Suspense>
        </CanvasRuntimeContext>
      </Canvas>
    </ThreeErrorBoundary>
  );
}
