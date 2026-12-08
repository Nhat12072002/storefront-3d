"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useRef, type RefObject } from "react";
import { NeutralToneMapping, PCFShadowMap, PerspectiveCamera, SRGBColorSpace, type Group } from "three";

import { ThreeErrorBoundary } from "../canvas/three-error-boundary";
import { FAMILY_VIEW_PRESETS, ProductModel } from "../models";
import { resolveViewPreset, type ViewPreset } from "../stage/camera-fit";
import { applyCameraPose, frameModel } from "../stage/frame-model";
import { useStage } from "../stage/stage-context";
import { StudioStage } from "../stage/studio-stage";
import type { RigYawSource } from "../stage/studio-lighting";
import { useModelRadius } from "../stage/use-model-bounds";
import { installRenderCapture, setRenderState } from "./render-capture";
import type { ProductRenderInput } from "./render-input";

/**
 * One product still for the image pipeline: a transparent, supersampled canvas of the output size
 * with the studio stage, the model framed for the requested view and the lighting rig turned with
 * the camera. Deterministic: the same input always produces the same pixels.
 */

/** Device pixels per output pixel; the capture downsamples, which smooths edges and fine detail. */
const SUPERSAMPLE = 2;
/** Frames drawn after framing before the still counts as settled (environment, shadows, uploads). */
const SETTLE_FRAMES = 10;
/** Stage size used for the first frame, before the model has been measured. */
const INITIAL_RADIUS = 0.15;

interface RenderCameraProps {
  root: RefObject<Group | null>;
  preset: ViewPreset;
  rigYawRef: RigYawSource;
  isMeasured: boolean;
}

function RenderCamera({ root, preset, rigYawRef, isMeasured }: RenderCameraProps) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const { requestShadowUpdate } = useStage();
  const progress = useRef({ isFramed: false, frames: 0 });

  useFrame(() => {
    const object = root.current;
    if (!object || !isMeasured || !(camera instanceof PerspectiveCamera)) return;
    const state = progress.current;
    if (!state.isFramed) {
      const pose = frameModel(object, preset, size.width / size.height);
      applyCameraPose(camera, pose);
      rigYawRef.current = pose.azimuth;
      requestShadowUpdate();
      state.isFramed = true;
      return;
    }
    state.frames += 1;
    if (state.frames === SETTLE_FRAMES) setRenderState("ready");
  });

  return null;
}

function ProductRenderContent({ input }: { input: ProductRenderInput }) {
  const root = useRef<Group>(null);
  const rigYawRef = useRef(0);
  const radius = useModelRadius(root, "still");
  const family = input.descriptor.kind === "procedural" ? input.descriptor.family : null;
  const preset = resolveViewPreset(input.view, family ? FAMILY_VIEW_PRESETS[family] : undefined);
  const framing = input.fill === undefined ? preset : { ...preset, fill: input.fill };

  return (
    <StudioStage deterministic rigYaw={rigYawRef} radius={radius ?? INITIAL_RADIUS}>
      <group ref={root}>
        <ProductModel descriptor={input.descriptor} colorKey={input.colorKey} dimensions={input.dimensions} />
      </group>
      <RenderCamera root={root} preset={framing} rigYawRef={rigYawRef} isMeasured={radius !== null} />
    </StudioStage>
  );
}

export function ProductRenderScene({ input }: { input: ProductRenderInput }) {
  return (
    <ThreeErrorBoundary fallback={null} onError={(error) => setRenderState("error", error)}>
      <div style={{ width: input.width, height: input.height, flex: "none" }}>
        <Canvas
          dpr={SUPERSAMPLE}
          gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true, toneMapping: NeutralToneMapping, outputColorSpace: SRGBColorSpace }}
          shadows={{ enabled: true, type: PCFShadowMap }}
          camera={{ fov: 22, near: 0.01, far: 20, position: [0, 0.1, 1] }}
          onCreated={({ gl }) =>
            installRenderCapture({ source: gl.domElement, width: input.width, height: input.height, background: input.background })
          }
        >
          <Suspense fallback={null}>
            <ProductRenderContent input={input} />
          </Suspense>
        </Canvas>
      </div>
    </ThreeErrorBoundary>
  );
}
