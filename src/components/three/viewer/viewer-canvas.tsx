"use client";

import { useEffect, useEffectEvent, useMemo, useRef, type RefObject } from "react";
import type { Group } from "three";

import type { ModelDescriptor } from "@/lib/three/model-descriptor";

import { PartMarker } from "../anatomy/part-marker";
import { ManagedCanvas } from "../canvas/managed-canvas";
import type { StageQuality } from "../canvas/use-stage-quality";
import { ProductModel } from "../models";
import { DEFAULT_VIEW_PRESETS } from "../stage/camera-fit";
import { StudioStage } from "../stage/studio-stage";
import { useAnimatedExplode } from "../stage/use-animated-explode";
import { useFitMeasure } from "../stage/use-fit-measure";
import { useViewerCamera } from "./use-viewer-camera";
import type { LiveBaseView, LiveViewFailure, LiveViewReady, ViewerAngle, ViewerCommands } from "./viewer-support";

/**
 * Entry of the viewer's lazy chunk (three.js, React Three Fiber, the model library): one managed
 * canvas (budgeted, paused offscreen, disposed on unmount) with the studio stage and the product.
 * The page loads it with next/dynamic the first time a shopper opens the 3D view (live-view.tsx).
 * Like every managed canvas it draws nothing until the scene's shaders have compiled, so the click
 * that opens the view never freezes the page while they link.
 */

/** Stage size for the first frames, before the model has been measured. */
const INITIAL_RADIUS = 0.15;

export interface ViewerCanvasProps {
  /** On screen: render on demand. Offscreen or fading out: paused. */
  isActive: boolean;
  quality: StageQuality;
  descriptor: ModelDescriptor;
  /** ProductVariant.colorKey: a change cross-fades the materials. */
  colorKey: string;
  /** Catalog dimension text ("190 × 165 × 82 mm"). */
  dimensions: string;
  /** Still the camera starts on (and returns to on reset). */
  baseView: LiveBaseView;
  isExploded: boolean;
  /** Incremented by the page to send the camera back to the framed view. */
  resetCount: number;
  /** Reduced motion (or an automated browser): no idle swing, no fling, near-instant moves. */
  isStatic: boolean;
  /** Play the idle swing once the first frame is on screen. */
  playIntro: boolean;
  /** Radians either way from the framed view, or null to turn all the way round (the product page). */
  turnLimit?: number | null;
  /** Stage surface that takes pointer and key input. */
  container: RefObject<HTMLElement | null>;
  /** Filled with the camera's commands (named angles, the ruler, Turn once) while the view is live. */
  commandsRef: RefObject<ViewerCommands | null>;
  /** The part the page marks (PartEntry.part), or null. */
  markedPart: string | null;
  /** The page's numbered dot, pinned to the marked part. */
  partDotRef: RefObject<HTMLElement | null>;
  /** Whole degrees the camera looks from, whenever they change. */
  onAngles: (azimuth: number, elevation: number) => void;
  /** Every frame the camera turns: its azimuth in degrees, unwrapped (called per frame: keep it to a DOM write). */
  onTurn: (azimuth: number) => void;
  /** The named angle the camera rests on, whenever that changes. */
  onHeldAngle: (angle: ViewerAngle | null) => void;
  /** A key, a named angle, a reset or Turn once came to rest, in whole degrees (never after a drag). */
  onSettle: (azimuth: number, elevation: number) => void;
  /** Turn once started or ended. */
  onTurningChange: (isTurning: boolean) => void;
  /** The shopper turned the view (called on every input event: keep it cheap and stable). */
  onInteract: () => void;
  onIntroDone: () => void;
  /** The first frame is on screen (and null again when the canvas goes away). */
  onReady: (ready: LiveViewReady | null) => void;
  onFailure: (failure: LiveViewFailure) => void;
}

type ViewerSceneProps = Omit<ViewerCanvasProps, "isActive" | "onFailure">;

function ViewerScene({
  quality,
  descriptor,
  colorKey,
  dimensions,
  baseView,
  isExploded,
  resetCount,
  isStatic,
  playIntro,
  turnLimit,
  container,
  commandsRef,
  markedPart,
  partDotRef,
  onAngles,
  onTurn,
  onHeldAngle,
  onSettle,
  onTurningChange,
  onInteract,
  onIntroDone,
  onReady,
}: ViewerSceneProps) {
  const root = useRef<Group>(null);
  const rigYawRef = useRef(0);
  const measureKey = useMemo(() => JSON.stringify([descriptor, dimensions]), [descriptor, dimensions]);
  const measure = useFitMeasure(root, measureKey);
  const animatedExplode = useAnimatedExplode(isExploded ? 1 : 0, measure.phase === "done" && !isStatic);
  const explode = measure.measuringExplode ?? animatedExplode;
  const reportReady = useEffectEvent(onReady);

  const ready = useViewerCamera({
    root,
    points: measure.points,
    explode,
    family: descriptor.kind === "procedural" ? descriptor.family : null,
    baseView,
    container,
    rigYawRef,
    resetCount,
    isStatic,
    playIntro,
    turnLimit,
    commandsRef,
    onAngles,
    onTurn,
    onHeldAngle,
    onSettle,
    onTurningChange,
    onInteract,
    onIntroDone,
  });

  useEffect(() => {
    reportReady(ready);
    return () => reportReady(null);
  }, [ready]);

  return (
    <StudioStage
      rigYaw={rigYawRef}
      radius={measure.points?.radius ?? INITIAL_RADIUS}
      shadowResolution={quality.shadowResolution}
      keyShadowMapSize={quality.keyShadowMapSize}
    >
      <group ref={root}>
        <ProductModel descriptor={descriptor} colorKey={colorKey} dimensions={dimensions} explode={explode} />
      </group>
      {/* Mounted with a mark only, after the camera's frame callback, so the dot follows the camera in the same frame. */}
      {markedPart && ready ? <PartMarker root={root} part={markedPart} dot={partDotRef} /> : null}
    </StudioStage>
  );
}

export function ViewerCanvas({ isActive, onFailure, ...scene }: ViewerCanvasProps) {
  return (
    <ManagedCanvas isActive={isActive} quality={scene.quality} fov={DEFAULT_VIEW_PRESETS.hero.fov} compileKey={scene.colorKey} stage="viewer" onFailure={onFailure}>
      <ViewerScene {...scene} />
    </ManagedCanvas>
  );
}
