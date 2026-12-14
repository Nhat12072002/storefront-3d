"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import type { Group } from "three";

import type { ModelDescriptor } from "@/lib/three/model-descriptor";

import type { StageQuality } from "../canvas/use-stage-quality";
import { FAMILY_VIEW_PRESETS, ProductModel } from "../models";
import { resolveViewPreset } from "../stage/camera-fit";
import { StudioStage } from "../stage/studio-stage";
import { useFitMeasure } from "../stage/use-fit-measure";
import type { AnatomyChannel, AnatomyOverlay } from "./anatomy-channel";
import { createOverlayTracker, trackOverlay, type OverlayTracker } from "./anatomy-overlay";
import { useAnatomyRig } from "./anatomy-rig";

/**
 * The live Anatomy: the product on the studio stage, assembled at the angle still's pose and taken
 * apart as the plate passes through the viewport (useAnatomyRig). The numbered dots, the centre
 * line and the explode instrument are page elements the scene moves in the frame it draws them
 * with, so they never lag their parts. Frames are drawn only while something moves.
 */

/** Stage size for the first frame, before the model has been measured (as the still renderer). */
const INITIAL_RADIUS = 0.15;

interface OverlayProps {
  root: RefObject<Group | null>;
  parts: readonly string[];
  isMeasured: boolean;
  explodeRef: RefObject<number>;
  overlayRef: RefObject<AnatomyOverlay>;
}

/**
 * Keeps the page's drawing on the parts. It runs after the parts have been placed for the frame
 * (they read the explode at a lower priority), with the camera the frame is drawn with.
 */
function DrawingOverlay({ root, parts, isMeasured, explodeRef, overlayRef }: OverlayProps) {
  const camera = useThree((state) => state.camera);
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  const tracker = useRef<OverlayTracker | null>(null);
  const partsKey = parts.join("|");

  // New parts (or a model measured again) take their anchors again.
  useEffect(() => {
    tracker.current = null;
  }, [partsKey, isMeasured]);

  // The overlay goes back to its resting state when the live view goes away.
  useEffect(() => {
    const overlay = overlayRef.current;
    return () => {
      overlay.layer?.removeAttribute("data-shown");
      overlay.axis?.style.removeProperty("opacity");
    };
  }, [overlayRef]);

  useFrame(() => {
    const object = root.current;
    if (!isMeasured || !object) return;
    tracker.current ??= createOverlayTracker(object, parts);
    trackOverlay(tracker.current, overlayRef.current, camera, width, height, explodeRef.current);
  });

  return null;
}

export interface AnatomySceneProps {
  descriptor: ModelDescriptor;
  colorKey: string;
  dimensions: string | null;
  quality: StageQuality;
  /** Names of the parts that carry a numbered dot (PartEntry.part). */
  parts: readonly string[];
  channelRef: RefObject<AnatomyChannel>;
  overlayRef: RefObject<AnatomyOverlay>;
  /** The first pose has been drawn and settled; `isMatched` when it is the still's own pose. */
  onReady: (isMatched: boolean) => void;
}

export function AnatomyScene({ descriptor, colorKey, dimensions, quality, parts, channelRef, overlayRef, onReady }: AnatomySceneProps) {
  const root = useRef<Group>(null);
  const rigYawRef = useRef(0);
  // The explode amount, written by the rig every frame and read by the model's parts.
  const explodeRef = useRef(0);
  const measureKey = useMemo(() => JSON.stringify([descriptor, dimensions]), [descriptor, dimensions]);
  const measure = useFitMeasure(root, measureKey);
  const isMeasured = measure.phase === "done";
  const family = descriptor.kind === "procedural" ? descriptor.family : null;
  const preset = useMemo(() => resolveViewPreset("angle", family ? FAMILY_VIEW_PRESETS[family] : undefined), [family]);

  useAnatomyRig({ points: measure.points, preset, channelRef, explodeRef, rigYawRef, onReady });

  return (
    <StudioStage
      rigYaw={rigYawRef}
      radius={measure.points?.radius ?? INITIAL_RADIUS}
      shadowResolution={quality.shadowResolution}
      keyShadowMapSize={quality.keyShadowMapSize}
    >
      <group ref={root}>
        {/* Measured through the prop (one render per pass, before anyone sees it), then driven per frame. */}
        <ProductModel
          descriptor={descriptor}
          colorKey={colorKey}
          dimensions={dimensions}
          explode={measure.measuringExplode ?? 0}
          explodeRef={isMeasured ? explodeRef : undefined}
        />
      </group>
      <DrawingOverlay root={root} parts={parts} isMeasured={isMeasured} explodeRef={explodeRef} overlayRef={overlayRef} />
    </StudioStage>
  );
}
