"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NeutralToneMapping, PCFShadowMap, SRGBColorSpace } from "three";

import { PrecompileScene } from "./precompile-scene";
import { ThreeErrorBoundary } from "./three-error-boundary";
import type { StageFailure } from "./use-live-stage";
import type { StageQuality } from "./use-stage-quality";

/**
 * The one way a live stage mounts WebGL. It owns the policies every 3D surface shares:
 *
 * - frameloop "demand": nothing renders unless something asks (a camera move, a colour fade);
 *   "never" while the stage is offscreen, so a paused canvas costs no GPU time at all.
 * - no frame before the scene's shaders have compiled (PrecompileScene), so mounting a stage
 *   never freezes the page while its programs link.
 * - the device pixel ratio is clamped to the stage's quality tier.
 * - a lost WebGL context or an error anywhere in the scene reports a failure; the stage then
 *   unmounts the canvas and keeps its still.
 * - unmounting disposes the renderer and releases the context (React Three Fiber does it). That
 *   release is never reported as a failure, so a stage that scrolls far away, closes or hides
 *   with its route goes live again on its return.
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

export function ManagedCanvas({ isActive, quality, fov, onFailure, className, children }: ManagedCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // A new camera object on every render would make React Three Fiber re-apply it mid-animation.
  const camera = useMemo(() => ({ fov, near: 0.01, far: 20, position: [0, 0.1, 1] as [number, number, number] }), [fov]);
  const failureRef = useRef(onFailure);
  const [isCompiled, setIsCompiled] = useState(false);
  const handleCompiled = useCallback(() => setIsCompiled(true), []);
  const isRendering = isActive && isCompiled;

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
  }, []);

  return (
    <ThreeErrorBoundary fallback={null} onError={() => failureRef.current("load-error")}>
      <Canvas
        ref={canvasRef}
        aria-hidden="true"
        frameloop={isRendering ? "demand" : "never"}
        dpr={quality.dpr}
        gl={GL_OPTIONS}
        shadows={SHADOW_OPTIONS}
        resize={RESIZE_OPTIONS}
        camera={camera}
        className={className}
      >
        <ResumeOnActivate isActive={isRendering} />
        {/* After the scene, in its boundary: it compiles once the whole scene exists (a model still loading suspends both). */}
        <Suspense fallback={null}>
          {children}
          <PrecompileScene onCompiled={handleCompiled} />
        </Suspense>
      </Canvas>
    </ThreeErrorBoundary>
  );
}
