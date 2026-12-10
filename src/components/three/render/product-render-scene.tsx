"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useRef, useState, type RefObject } from "react";
import { NeutralToneMapping, PCFShadowMap, PerspectiveCamera, SRGBColorSpace, Vector4, type Group, type Object3D } from "three";

import { ThreeErrorBoundary } from "../canvas/three-error-boundary";
import { FAMILY_VIEW_PRESETS, ProductModel } from "../models";
import { collectFitPoints, projectExtent, resolveViewPreset, type CameraPose, type ViewPreset } from "../stage/camera-fit";
import { applyCameraPose, frameModel, framingPoints } from "../stage/frame-model";
import { pointsRadius } from "../stage/camera-fit";
import { shadowOutline, shadowReach } from "../stage/shadow-extent";
import { useStage } from "../stage/stage-context";
import { StudioStage } from "../stage/studio-stage";
import type { RigYawSource } from "../stage/studio-lighting";
import { useModelRadius } from "../stage/use-model-bounds";
import { createStillCapture, type StillCapture } from "./render-capture";
import type { ProductRenderInput } from "./render-input";

/**
 * One product still for the image pipeline: a transparent, supersampled canvas of the output size
 * with the studio stage, the model framed for the requested view and the lighting rig turned with
 * the camera. Deterministic: the same input always produces the same pixels. Once the still has
 * settled it hands its capture to `onReady`; a failure goes to `onError`. The render page passes
 * both on to scripts/render-images.ts; the admin's picture renderer uses them directly.
 */

/** Device pixels per output pixel; the capture downsamples, which smooths edges and fine detail. */
const SUPERSAMPLE = 2;
/** Frames drawn after framing before the still counts as settled (environment, shadows, uploads). */
const SETTLE_FRAMES = 10;
/** Stage size used for the first frame, before the model has been measured. */
const INITIAL_RADIUS = 0.15;
/**
 * Band along an edge of the still over which the ground shadow fades out (normalised device units:
 * 2 spans the frame), fully clear in its outer 40%: on a 1600 px still the last 14 px hold no
 * shadow at all. Framed views already keep their shadow clear of it (SHADOW_FRAME_LIMIT).
 */
const STILL_FRAME_FADE = 0.045;
/** A product within this distance of an edge (normalised device units) counts as leaving the frame there. */
const EDGE_TOLERANCE = 0.01;

/**
 * Fades the shadow toward each edge of the still that the product stays clear of: every edge of a
 * framed view, and in a detail crop all but the edges the product runs off (its shadow may run off
 * with it there, as it would in a photograph).
 */
function writeFrameFade(out: Vector4, object: Object3D, pose: CameraPose, aspect: number) {
  const extent = projectExtent(collectFitPoints(object), pose, aspect);
  const fade = (isClear: boolean) => (isClear ? STILL_FRAME_FADE : 0);
  out.set(
    fade(extent.maxY < 1 - EDGE_TOLERANCE),
    fade(extent.maxX < 1 - EDGE_TOLERANCE),
    fade(extent.minY > EDGE_TOLERANCE - 1),
    fade(extent.minX > EDGE_TOLERANCE - 1),
  );
}

interface RenderCameraProps {
  root: RefObject<Group | null>;
  preset: ViewPreset;
  rigYawRef: RigYawSource;
  /** Shadow fade along the still's edges, written once the view is framed. */
  frameFade: Vector4;
  isMeasured: boolean;
  /** Called once, when the still has settled. */
  onSettled: () => void;
}

function RenderCamera({ root, preset, rigYawRef, frameFade, isMeasured, onSettled }: RenderCameraProps) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const { requestShadowUpdate } = useStage();
  const progress = useRef({ isFramed: false, frames: 0 });

  useFrame(() => {
    const object = root.current;
    if (!object || !isMeasured || !(camera instanceof PerspectiveCamera)) return;
    const state = progress.current;
    if (!state.isFramed) {
      const aspect = size.width / size.height;
      const pose = frameModel(object, preset, aspect);
      applyCameraPose(camera, pose);
      writeFrameFade(frameFade, object, pose, aspect);
      // DEBUG-SHADOWS (temporary)
      {
        const raw = collectFitPoints(object);
        const radiusNow = pointsRadius(raw);
        const sample = framingPoints(raw, radiusNow);
        const outline = shadowOutline(raw, radiusNow);
        const body = projectExtent(sample.subarray(0, sample.length - outline.length), pose, aspect);
        const ring = projectExtent(outline, pose, aspect);
        (window as unknown as Record<string, unknown>).__SHADOW_DEBUG__ = { radiusNow, reach: shadowReach(radiusNow), outlinePoints: outline.length / 3, body, ring, distance: pose.distance, fade: frameFade.toArray() };
      }
      rigYawRef.current = pose.azimuth;
      requestShadowUpdate();
      state.isFramed = true;
      return;
    }
    state.frames += 1;
    if (state.frames === SETTLE_FRAMES) onSettled();
  });

  return null;
}

function ProductRenderContent({ input, onSettled }: { input: ProductRenderInput; onSettled: () => void }) {
  const root = useRef<Group>(null);
  const rigYawRef = useRef(0);
  // No fade until the view is framed (the first frames are never captured).
  const [frameFade] = useState(() => new Vector4());
  const radius = useModelRadius(root, "still");
  const family = input.descriptor.kind === "procedural" ? input.descriptor.family : null;
  const preset = resolveViewPreset(input.view, family ? FAMILY_VIEW_PRESETS[family] : undefined);
  const framing = input.fill === undefined ? preset : { ...preset, fill: input.fill };

  return (
    <StudioStage deterministic rigYaw={rigYawRef} radius={radius ?? INITIAL_RADIUS} shadowFrameFade={frameFade}>
      <group ref={root}>
        <ProductModel descriptor={input.descriptor} colorKey={input.colorKey} dimensions={input.dimensions} />
      </group>
      <RenderCamera
        root={root}
        preset={framing}
        rigYawRef={rigYawRef}
        frameFade={frameFade}
        isMeasured={radius !== null}
        onSettled={onSettled}
      />
    </StudioStage>
  );
}

export interface ProductRenderSceneProps {
  input: ProductRenderInput;
  /** The still has settled: capture it now (it stays as it is until the scene unmounts). */
  onReady: (capture: StillCapture) => void;
  /** The scene failed: a shader, the model, the WebGL context. */
  onError: (error: unknown) => void;
}

export function ProductRenderScene({ input, onReady, onError }: ProductRenderSceneProps) {
  const captureRef = useRef<StillCapture | null>(null);
  const handleSettled = () => {
    if (captureRef.current) onReady(captureRef.current);
    else onError(new Error("The canvas was not created"));
  };
  return (
    <ThreeErrorBoundary fallback={null} onError={onError}>
      <div style={{ width: input.width, height: input.height, flex: "none" }}>
        <Canvas
          dpr={SUPERSAMPLE}
          gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true, toneMapping: NeutralToneMapping, outputColorSpace: SRGBColorSpace }}
          shadows={{ enabled: true, type: PCFShadowMap }}
          camera={{ fov: 22, near: 0.01, far: 20, position: [0, 0.1, 1] }}
          onCreated={({ gl }) => {
            captureRef.current = createStillCapture({
              source: gl.domElement,
              width: input.width,
              height: input.height,
              background: input.background,
            });
          }}
        >
          <Suspense fallback={null}>
            <ProductRenderContent input={input} onSettled={handleSettled} />
          </Suspense>
        </Canvas>
      </div>
    </ThreeErrorBoundary>
  );
}
