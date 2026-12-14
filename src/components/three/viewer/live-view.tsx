"use client";

import { Rotate3d, RotateCcw, Square, UnfoldHorizontal } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FocusEvent, type RefObject } from "react";
import { createPortal } from "react-dom";

import { useMotionPaused } from "@/components/motion/motion-pause-store";
import { FINE_POINTER_QUERY } from "@/components/motion/tokens";
import { useStaticMotion } from "@/components/motion/use-static-motion";
import { ICON_PROPS } from "@/components/ui/icon";
import { Spinner } from "@/components/ui/spinner";
import { useMediaQuery } from "@/hooks/use-media-query";
import type { ModelDescriptor } from "@/lib/three/model-descriptor";
import type { PartEntry } from "@/lib/three/product-parts";
import { cn, padFigure } from "@/lib/utils";

import { hasHardwareWebGL, isLowPowerDevice, isSaveDataOn } from "../canvas/capabilities";
import { ThreeErrorBoundary } from "../canvas/three-error-boundary";
import { useCanvasSlot } from "../canvas/use-canvas-slot";
import { useStageQuality, type StageQuality } from "../canvas/use-stage-quality";
import { useStageVisibility } from "../canvas/use-stage-visibility";
import { AngleChips } from "./angle-chips";
import { turnedToMessage } from "./side-names";
import { placeNeedle, ViewRuler } from "./view-ruler";
import { ViewerPartDot, ViewerParts } from "./viewer-parts";
import {
  hasLiveView,
  VIEWER_CONTROL_CLASSES,
  type LiveBaseView,
  type LiveViewFailure,
  type LiveViewReady,
  type ViewerAngle,
  type ViewerCommands,
} from "./viewer-support";

/**
 * The live 3D view of a product, laid over the gallery stage. This module carries no three.js:
 * the canvas (viewer-canvas.tsx) is a separate chunk that downloads the first time a shopper opens
 * the view, or a moment earlier when the pointer rests on the 3D thumbnail. Until the first frame
 * is drawn the gallery keeps the still on the stage as a poster; the canvas then fades in over it.
 *
 * On the product page the view turns all the way round. Under the stage (`toolsTarget`) it sets
 * out a ruler with a needle at its heading, the named angles and the parts (over-ear and turntable
 * models: each turns the product to face its part and marks it with a numbered dot); on the stage,
 * Turn once takes the product round one time. A turn that comes to rest from a key, an angle or Turn once is said
 * politely to screen readers ("Turned to back"); drags stay silent.
 *
 * Policies: one of the site's two canvas slots while the stage is near the viewport (released when
 * it scrolls far away), no frames while it is offscreen, a lower render budget on phones and
 * low-power devices. Opening it is always the shopper's choice, so the device limits that keep
 * other stages on their stills only lower the quality here; WebGL itself is checked by the page.
 */

const loadViewerCanvas = () => import("./viewer-canvas").then((module) => module.ViewerCanvas);
const ViewerCanvas = dynamic(loadViewerCanvas, { ssr: false });

/**
 * Starts downloading the viewer ahead of a likely click (pointer resting on the 3D thumbnail).
 * Not under Save-Data, and not where the click would only say that this browser has no 3D.
 */
export function preloadLiveView(): void {
  if (isSaveDataOn() || !hasHardwareWebGL()) return;
  loadViewerCanvas().catch(() => undefined);
}

/** Entry-level phones and old laptops: fewer pixels and smaller shadow maps than the phone tier. */
const LOW_POWER_QUALITY: StageQuality = { dpr: [1, 1.25], shadowResolution: 512, keyShadowMapSize: 512, isCompact: true };

// The device answer never changes during a visit: nothing to subscribe to.
const subscribeNever = () => () => undefined;
const notLowPowerOnServer = () => false;

function useViewerQuality(): StageQuality {
  const quality = useStageQuality();
  const isLowPower = useSyncExternalStore(subscribeNever, isLowPowerDevice, notLowPowerOnServer);
  return isLowPower ? LOW_POWER_QUALITY : quality;
}

/** The last polite message: a new id makes the region read it again, even when the words repeat. */
interface Announcement {
  id: number;
  text: string;
}

export interface LiveViewProps {
  /** The stage plate: the canvas mounts while it is near the viewport and renders while it is on screen. */
  stage: RefObject<HTMLElement | null>;
  /** Where the ruler and the angles go, under the stage (without one the view goes without them). */
  toolsTarget?: HTMLElement | null;
  /** False while the stage hands back to a still: the canvas fades out, then the page unmounts it. */
  isShown: boolean;
  descriptor: ModelDescriptor;
  colorKey: string;
  /** Catalog dimension text. */
  dimensions: string;
  /** Still the camera starts on: the gallery shows it as the poster until the first frame. */
  baseView: LiveBaseView;
  /** The model's named parts (product-parts), offered under the angles; none for other families. */
  parts?: readonly PartEntry[];
  /** The product in its colour, for screen readers: "Sotto One in Graphite". */
  label: string;
  /** The canvas covers the poster (true) or the poster must show again (false). */
  onReadyChange: (isReady: boolean) => void;
  onFailure: (failure: LiveViewFailure) => void;
}

const NO_PARTS: readonly PartEntry[] = [];

export function LiveView({
  stage,
  toolsTarget = null,
  isShown,
  descriptor,
  colorKey,
  dimensions,
  baseView,
  parts = NO_PARTS,
  label,
  onReadyChange,
  onFailure,
}: LiveViewProps) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const azimuthRef = useRef<HTMLSpanElement>(null);
  const elevationRef = useRef<HTMLSpanElement>(null);
  const needleRef = useRef<HTMLSpanElement | null>(null);
  const partDotRef = useRef<HTMLSpanElement>(null);
  const turnRef = useRef(0);
  const commandsRef = useRef<ViewerCommands | null>(null);
  const descriptionId = useId();
  const quality = useViewerQuality();
  const isStatic = useStaticMotion();
  const [isMotionPaused] = useMotionPaused();
  const isFinePointer = useMediaQuery(FINE_POINTER_QUERY);
  const { isNear, isVisible } = useStageVisibility(stage);
  // A family withheld from 3D (PLACEHOLDER_FAMILIES) gets no canvas, should the page open it anyway.
  const isWithheld = !hasLiveView(descriptor);
  const hasSlot = useCanvasSlot(isNear && !isWithheld, isVisible);
  const [ready, setReady] = useState<LiveViewReady | null>(null);
  const [isExploded, setIsExploded] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [hasPlayedIntro, setHasPlayedIntro] = useState(false);
  const [isKeyboardFocus, setIsKeyboardFocus] = useState(false);
  const [heldAngle, setHeldAngle] = useState<ViewerAngle | null>(null);
  const [isTurning, setIsTurning] = useState(false);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [markedPart, setMarkedPart] = useState<string | null>(null);

  const isReady = hasSlot && ready !== null;
  const isLive = isShown && isReady;

  useEffect(() => {
    if (isWithheld) onFailure("placeholder");
  }, [isWithheld, onFailure]);

  const handleReady = useCallback(
    (next: LiveViewReady | null) => {
      setReady(next);
      onReadyChange(next !== null);
      // A canvas that goes away (scrolled far off) takes its motion with it.
      if (next === null) setIsTurning(false);
    },
    [onReadyChange],
  );
  const handleInteract = useCallback(() => setHasInteracted(true), []);
  const handleIntroDone = useCallback(() => setHasPlayedIntro(true), []);
  const handleAngles = useCallback((azimuth: number, elevation: number) => {
    if (azimuthRef.current) azimuthRef.current.textContent = `${String(azimuth).padStart(3, "0")}°`;
    if (elevationRef.current) elevationRef.current.textContent = `${padFigure(elevation)}°`;
  }, []);
  const handleTurn = useCallback((azimuth: number) => {
    turnRef.current = azimuth;
    if (needleRef.current) placeNeedle(needleRef.current, azimuth);
  }, []);
  const handleSettle = useCallback((azimuth: number, elevation: number) => {
    setAnnouncement((last) => ({ id: (last?.id ?? 0) + 1, text: turnedToMessage(azimuth, elevation) }));
  }, []);
  // The ruler mounts after the canvas has reported a turn: it starts at the latest heading.
  const attachNeedle = useCallback((track: HTMLSpanElement | null) => {
    needleRef.current = track;
    if (track) placeNeedle(track, turnRef.current);
  }, []);
  const handleScrub = useCallback((azimuth: number, isScrubbing: boolean) => commandsRef.current?.turnTo(azimuth, isScrubbing), []);
  const handleSelectAngle = useCallback((angle: ViewerAngle) => commandsRef.current?.showAngle(angle), []);
  // A part turns the product to face it (opening the cups first for one hidden inside) and is marked; pressed again, it is let go.
  const handleSelectPart = (entry: PartEntry) => {
    if (entry.part === markedPart) {
      setMarkedPart(null);
      return;
    }
    if (entry.opens && ready?.canExplode) setIsExploded(true);
    if (entry.azimuth !== undefined) commandsRef.current?.turnTo(entry.azimuth, false);
    setMarkedPart(entry.part);
  };
  const markedIndex = parts.findIndex((entry) => entry.part === markedPart);

  const reset = () => {
    setResetCount((count) => count + 1);
    setMarkedPart(null);
  };
  const handleFocus = (event: FocusEvent<HTMLDivElement>) => setIsKeyboardFocus(event.currentTarget.matches(":focus-visible"));

  const hint = isKeyboardFocus ? "Arrow keys turn it" : isFinePointer ? "Drag to turn" : "Swipe to turn";

  return (
    <>
      <div
        ref={surfaceRef}
        role="img"
        aria-label={`${label}, 3D view`}
        aria-describedby={descriptionId}
        tabIndex={isShown ? 0 : -1}
        onDoubleClick={reset}
        onFocus={handleFocus}
        onBlur={() => setIsKeyboardFocus(false)}
        className={cn(
          "absolute inset-0 z-raised touch-pan-y select-none -outline-offset-2",
          isLive ? "cursor-grab active:cursor-grabbing" : "pointer-events-none",
        )}
      >
        <div className={cn("absolute inset-0 transition-opacity duration-slow ease-out", isLive ? "opacity-100" : "opacity-0")}>
          {hasSlot ? (
            <ThreeErrorBoundary fallback={null} onError={() => onFailure("load-error")}>
              <ViewerCanvas
                isActive={isShown && isVisible}
                quality={quality}
                descriptor={descriptor}
                colorKey={colorKey}
                dimensions={dimensions}
                baseView={baseView}
                isExploded={isExploded}
                resetCount={resetCount}
                isStatic={isStatic}
                playIntro={!hasPlayedIntro && !isMotionPaused}
                turnLimit={null}
                container={surfaceRef}
                commandsRef={commandsRef}
                markedPart={markedIndex >= 0 ? markedPart : null}
                partDotRef={partDotRef}
                onAngles={handleAngles}
                onTurn={handleTurn}
                onHeldAngle={setHeldAngle}
                onSettle={handleSettle}
                onTurningChange={setIsTurning}
                onInteract={handleInteract}
                onIntroDone={handleIntroDone}
                onReady={handleReady}
                onFailure={onFailure}
              />
            </ThreeErrorBoundary>
          ) : null}
          <ViewerPartDot dotRef={partDotRef} number={markedIndex >= 0 ? markedIndex + 1 : null} />
        </div>
      </div>
      <p id={descriptionId} className="sr-only">
        Drag or swipe sideways to turn the product all the way round. With the view focused, the arrow keys turn and tilt it,
        Shift with an arrow turns it by an eighth, Page Up and Page Down by a quarter, End shows its back, and Home or a
        double-click resets it.
      </p>
      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement ? <span key={announcement.id}>{announcement.text}</span> : null}
      </p>

      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-raised flex items-start justify-between gap-4 p-4 md:p-5">
        <p className={cn("type-label text-fg-muted transition-opacity duration-slow", isLive ? "opacity-100" : "opacity-0")}>
          AZ <span ref={azimuthRef} className="type-figure text-fg">000°</span>{" "}
          <span className="ml-1.5">EL</span> <span ref={elevationRef} className="type-figure text-fg">00°</span>
        </p>
        <p
          className={cn(
            "type-label text-fg-muted transition-opacity duration-slow",
            isLive && (!hasInteracted || isKeyboardFocus) ? "opacity-100" : "opacity-0",
          )}
        >
          {hint}
        </p>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-raised flex items-end justify-between gap-3 p-3 md:p-4">
        {/* Far down the page the canvas is released; it only loads again (and says so) on the way back. */}
        {isShown && isNear && !isReady ? (
          <p role="status" className="flex min-h-11 items-center gap-2 px-1 type-label text-fg-muted">
            <Spinner />
            Loading 3D view
          </p>
        ) : isLive ? (
          <button type="button" onClick={() => commandsRef.current?.setTurning(!isTurning)} className={VIEWER_CONTROL_CLASSES}>
            {isTurning ? <Square {...ICON_PROPS} fill="currentColor" className="size-2.5" /> : <Rotate3d {...ICON_PROPS} className="size-4" />}
            {isTurning ? "Stop turning" : "Turn once"}
          </button>
        ) : (
          // Holds the bar's height, so the bar never resizes as the status and the controls swap.
          <span className="min-h-11" />
        )}
        {isLive ? (
          <div className="flex justify-end gap-2">
            {ready?.canExplode ? (
              <button
                type="button"
                aria-pressed={isExploded}
                aria-label="Exploded view"
                onClick={() => setIsExploded((value) => !value)}
                className={VIEWER_CONTROL_CLASSES}
              >
                <UnfoldHorizontal {...ICON_PROPS} className="size-4" />
                <span className="md:hidden">Explode</span>
                <span className="hidden md:inline">Exploded view</span>
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Reset view"
              onClick={reset}
              className={cn(VIEWER_CONTROL_CLASSES, "max-md:w-11 max-md:justify-center max-md:px-0")}
            >
              <RotateCcw {...ICON_PROPS} className="size-4" />
              <span className="hidden md:inline">Reset view</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* The tools take their room as soon as the view opens (no shift when it goes live) and fade in with it. */}
      {toolsTarget && isShown
        ? createPortal(
            <div inert={!isLive} className={cn("transition-opacity duration-slow ease-out", isLive ? "opacity-100" : "opacity-0")}>
              <ViewRuler needleRef={attachNeedle} onScrub={handleScrub} />
              <AngleChips held={heldAngle} onSelect={handleSelectAngle} className="mt-3" />
              {parts.length > 0 ? <ViewerParts parts={parts} marked={markedPart} onSelect={handleSelectPart} className="mt-3" /> : null}
            </div>,
            toolsTarget,
          )
        : null}
    </>
  );
}
