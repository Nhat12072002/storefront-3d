"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useRef, useState, type RefObject } from "react";
import { NeutralToneMapping, PCFShadowMap, PerspectiveCamera, SRGBColorSpace, Vector4, type Group, type Object3D } from "three";

import { ThreeErrorBoundary } from "../canvas/three-error-boundary";
import { FAMILY_VIEW_PRESETS, ProductModel } from "../models";
import { collectFitPoints, fitView, projectExtent, resolveViewPreset, type CameraPose, type ViewPreset } from "../stage/camera-fit";
import { applyCameraPose, frameModel, framingPoints } from "../stage/frame-model";
import { anchorParts, projectAnchors } from "../stage/part-anchors";
import { useStage } from "../stage/stage-context";
import { StudioStage } from "../stage/studio-stage";
import type { RigYawSource } from "../stage/studio-lighting";
import { useModelRadius } from "../stage/use-model-bounds";
import { createTurnFraming, createTurnPose, turnPose } from "../turn/turn-framing";
import { createStillCapture, type StillCapture } from "./render-capture";
import type { ProductRenderInput, RenderAnchor } from "./render-input";

/**
 * One product still for the image pipeline: a transparent, supersampled canvas of the output size
 * with the studio stage, the model framed for the requested view and the lighting rig turned with
 * the camera. Deterministic: the same input always produces the same pixels. Once the still has
 * settled it hands its capture to `onReady`, with where the input's parts fall on it; a failure
 * goes to `onError`. The render page passes both on to scripts/render-images.ts; the admin's
 * picture renderer uses them directly.
 *
 * Beyond the catalogue's views, an input can turn the camera (azimuth, elevation) and take the
 * model apart (explode), as the anatomy stills are drawn, or stand at an angle of One turn (turn),
 * framed as the live turn frames it. Inputs without those fields frame exactly as they always have.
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
/** Decimal places kept for a part's position on the still (percent): a hundredth is a sixth of a pixel at 1600 px. */
const ANCHOR_DECIMALS = 2;

/** The view's camera with the input's overrides; an input without them gets the view's preset as it is. */
function stillPreset(input: ProductRenderInput): ViewPreset {
  const family = input.descriptor.kind === "procedural" ? input.descriptor.family : null;
  const preset = resolveViewPreset(input.view, family ? FAMILY_VIEW_PRESETS[family] : undefined);
  const { fill, azimuth, elevation } = input;
  if (fill === undefined && azimuth === undefined && elevation === undefined) return preset;
  return {
    ...preset,
    ...(fill === undefined ? {} : { fill }),
    ...(azimuth === undefined ? {} : { azimuth }),
    ...(elevation === undefined ? {} : { elevation }),
  };
}

/**
 * The camera pose of the still.
 * - A turn still: the turn framing (turnPose, posterWeight 0) at θ from the view's heading, built
 *   from the model's sample and the stage radius exactly as One turn's live rig builds it, so the
 *   still matches the live turn at that angle.
 * - A model taken apart: framed with the stage radius it was measured at while assembled, as the
 *   live stages frame it (frame-model.ts), so its shadow reach matches theirs.
 * - Every other still: frameModel, as the catalogue always was.
 */
function stillPose(object: Object3D, input: ProductRenderInput, preset: ViewPreset, radius: number, aspect: number): CameraPose {
  if (input.turn) {
    const framing = createTurnFraming(collectFitPoints(object), radius, preset, aspect);
    return turnPose(framing, preset.azimuth + input.turn.theta, input.turn.elevation, 0, createTurnPose());
  }
  if (input.explode !== undefined && !preset.focusDetail) return fitView(framingPoints(collectFitPoints(object), radius), preset, aspect);
  return frameModel(object, preset, aspect);
}

function roundTo(value: number, decimals: number): number {
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale;
}

/** Where each named part falls on the still, in percent; parts the model does not have are left out. */
function locateParts(root: Object3D, names: readonly string[], camera: PerspectiveCamera): RenderAnchor[] {
  return projectAnchors(anchorParts(root, names), camera).map(({ part, x, y }) => ({
    part,
    x: roundTo(x, ANCHOR_DECIMALS),
    y: roundTo(y, ANCHOR_DECIMALS),
  }));
}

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
  /** The still's camera pose for the model as it stands, at the frame's aspect. */
  frame: (object: Object3D, aspect: number) => CameraPose;
  rigYawRef: RigYawSource;
  /** Shadow fade along the still's edges, written once the view is framed. */
  frameFade: Vector4;
  isMeasured: boolean;
  /** Called once, when the still has settled, with the camera it was drawn by. */
  onSettled: (camera: PerspectiveCamera) => void;
}

function RenderCamera({ root, frame, rigYawRef, frameFade, isMeasured, onSettled }: RenderCameraProps) {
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
      const pose = frame(object, aspect);
      applyCameraPose(camera, pose);
      writeFrameFade(frameFade, object, pose, aspect);
      rigYawRef.current = pose.azimuth;
      requestShadowUpdate();
      state.isFramed = true;
      return;
    }
    state.frames += 1;
    if (state.frames === SETTLE_FRAMES) onSettled(camera);
  });

  return null;
}

interface ProductRenderContentProps {
  input: ProductRenderInput;
  onSettled: (anchors: readonly RenderAnchor[]) => void;
}

function ProductRenderContent({ input, onSettled }: ProductRenderContentProps) {
  const root = useRef<Group>(null);
  const rigYawRef = useRef(0);
  // No fade until the view is framed (the first frames are never captured).
  const [frameFade] = useState(() => new Vector4());
  const radius = useModelRadius(root, "still");
  const preset = stillPreset(input);
  // The model is measured assembled (the stage radius sets the shadow's softness), then taken apart
  // before the camera frames it.
  const explode = input.explode === undefined ? undefined : radius === null ? 0 : input.explode;

  const frame = (object: Object3D, aspect: number) => stillPose(object, input, preset, radius ?? INITIAL_RADIUS, aspect);
  const handleSettled = (camera: PerspectiveCamera) => {
    const object = root.current;
    onSettled(object && input.anchors ? locateParts(object, input.anchors, camera) : []);
  };

  return (
    <StudioStage deterministic rigYaw={rigYawRef} radius={radius ?? INITIAL_RADIUS} shadowFrameFade={frameFade}>
      <group ref={root}>
        <ProductModel descriptor={input.descriptor} colorKey={input.colorKey} dimensions={input.dimensions} explode={explode} />
      </group>
      <RenderCamera
        root={root}
        frame={frame}
        rigYawRef={rigYawRef}
        frameFade={frameFade}
        isMeasured={radius !== null}
        onSettled={handleSettled}
      />
    </StudioStage>
  );
}

export interface ProductRenderSceneProps {
  input: ProductRenderInput;
  /**
   * The still has settled: capture it now (it stays as it is until the scene unmounts). `anchors`
   * holds where the input's parts fall on it (empty when it names none).
   */
  onReady: (capture: StillCapture, anchors: readonly RenderAnchor[]) => void;
  /** The scene failed: a shader, the model, the WebGL context. */
  onError: (error: unknown) => void;
}

export function ProductRenderScene({ input, onReady, onError }: ProductRenderSceneProps) {
  const captureRef = useRef<StillCapture | null>(null);
  const handleSettled = (anchors: readonly RenderAnchor[]) => {
    if (captureRef.current) onReady(captureRef.current, anchors);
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
