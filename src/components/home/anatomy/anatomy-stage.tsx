"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { FigureLabel } from "@/components/product/figure-label";
import { createAnatomyChannel, createAnatomyOverlay, partLeader } from "@/components/three/anatomy/anatomy-channel";
import type { StillReason } from "@/components/three/canvas/capabilities";
import { useLiveStage, type StageFailure } from "@/components/three/canvas/use-live-stage";
import { useStageQuality } from "@/components/three/canvas/use-stage-quality";
import { preloadModel } from "@/components/three/models/prepare-model";
import { Grid } from "@/components/ui/layout";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useScrollProgress } from "@/hooks/use-scroll-progress";
import { cn } from "@/lib/utils";

import type { AnatomyData } from "./anatomy-types";
import { ExplodeScale } from "./explode-scale";
import { PartCallout, PartsList } from "./parts-list";

const loadAnatomyCanvas = () => import("@/components/three/anatomy/anatomy-canvas").then((module) => module.AnatomyCanvas);
const AnatomyCanvas = dynamic(loadAnatomyCanvas, { ssr: false });

/**
 * still: the angle still shows (first paint, and while the canvas waits or boots);
 * fading: the live canvas, drawn at the scroll's pose, fades in over the still;
 * live: the canvas shows the drawing.
 */
type AnatomyView = "still" | "fading" | "live";

/**
 * What the plate shows, on the drawing for styles and tests: the resting drawing (the exploded
 * still with its dots), the angle still waiting for the canvas, or the live drawing.
 */
type AnatomyState = "static" | "still" | "live";

/** Reasons that keep the resting drawing for the visit: nothing will come apart on this device. */
const STATIC_REASONS: ReadonlySet<StillReason> = new Set([
  "no-model",
  "no-webgl",
  "save-data",
  "low-power",
  "reduced-motion",
  "context-lost",
  "load-error",
]);
/** The canvas fades in slowly over the still of its own pose, quickly over another so two poses never ghost. */
const MATCHED_FADE_MS = 900;
const UNMATCHED_FADE_MS = 300;
/** The chunk and the model are fetched and prepared this far ahead of the plate. */
const PRELOAD_MARGIN = "150% 0px";
/** Where a dot waits, off the plate, until the live scene has placed it. */
const PARKED = { transform: "translate3d(-200px, -200px, 0)" } as const;

/** A canvas that failed this visit is not tried again until the next one: the resting drawing takes over. */
let hasFailedThisVisit = false;

function subscribeToPageVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}
const isPageVisible = () => document.visibilityState === "visible";
const isVisibleOnServer = () => true;

export interface AnatomyStageProps extends AnatomyData {
  /** Figure number on the page ("Fig. 05"). */
  figureIndex: number;
  figureTitle: string;
  /** Names the live stage for the canvas budget; a new key tries again after a failure. */
  stageKey: string;
  /** Closes the parts column (price and a link on home). */
  aside?: ReactNode;
  className?: string;
}

/**
 * The client island of an Anatomy drawing: a stone plate where the product comes apart as the
 * plate passes through the viewport, a numbered dot on each part, and the parts list beside it.
 * The live canvas runs where the stage rules allow it (hardware WebGL, the canvas budget, near the
 * viewport); everywhere else the plate rests on the exploded still with its dots, decided by CSS at
 * first paint for reduced motion and no scripting (motion-still) and by the stage rules after.
 */
export function AnatomyStage({
  product,
  model,
  color,
  parts,
  angleStill,
  explodedStill,
  figureIndex,
  figureTitle,
  stageKey,
  aside,
  className,
}: AnatomyStageProps) {
  const plateRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef(createAnatomyChannel());
  const overlayRef = useRef(createAnatomyOverlay());
  const [view, setView] = useState<AnatomyView>("still");
  const [fadeMs, setFadeMs] = useState(MATCHED_FADE_MS);
  const [activePart, setActivePart] = useState<string | null>(null);

  const isReducedMotion = useReducedMotion();
  const quality = useStageQuality();
  const isPageShown = useSyncExternalStore(subscribeToPageVisibility, isPageVisible, isVisibleOnServer);
  const stage = useLiveStage(plateRef, { hasModel: model !== null && !hasFailedThisVisit, resetKey: stageKey });
  const { reportFailure } = stage;
  const isStatic = isReducedMotion || (stage.reason !== null && STATIC_REASONS.has(stage.reason));
  const state: AnatomyState = isStatic ? "static" : view === "still" ? "still" : "live";
  const restingStill = explodedStill ?? angleStill;
  const partNames = useMemo(() => parts.map((entry) => entry.part), [parts]);

  // The scroll is the drawing's only control: the plate's passage goes to the live scene.
  useScrollProgress(
    plateRef,
    ({ progress }) => {
      const channel = channelRef.current;
      if (channel.progress === progress) return;
      channel.progress = progress;
      channel.invalidate?.();
    },
    { isEnabled: model !== null && !isStatic },
  );

  // Well before the plate is near, fetch the 3D chunk and prepare the model (textures in the
  // worker, geometry in idle tasks), so the canvas mounts without a long task.
  useEffect(() => {
    const plate = plateRef.current;
    if (!plate || !model || isStatic) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        loadAnatomyCanvas().catch(() => undefined);
        preloadModel(model, color.key, product.dimensions);
      },
      { rootMargin: PRELOAD_MARGIN },
    );
    observer.observe(plate);
    return () => observer.disconnect();
  }, [model, color.key, product.dimensions, isStatic]);

  // The fade over the still runs its course, then the canvas takes over.
  useEffect(() => {
    if (view !== "fading") return;
    const timer = window.setTimeout(() => setView("live"), fadeMs);
    return () => window.clearTimeout(timer);
  }, [view, fadeMs]);

  const handleReady = useCallback((isMatched: boolean) => {
    setFadeMs(isMatched ? MATCHED_FADE_MS : UNMATCHED_FADE_MS);
    setView((current) => (current === "still" ? "fading" : current));
  }, []);

  const handleLost = useCallback(() => setView("still"), []);

  const handleFailure = useCallback(
    (failure: StageFailure) => {
      hasFailedThisVisit = true;
      reportFailure(failure);
    },
    [reportFailure],
  );

  // The scene writes the page's drawing through these (a dot per part, the centre line, the scale).
  const dotRefs = useMemo(
    () =>
      new Map(
        partNames.map((part) => [
          part,
          (node: HTMLSpanElement | null) => {
            const dots = overlayRef.current.dots;
            if (node) dots.set(part, node);
            else dots.delete(part);
          },
        ]),
      ),
    [partNames],
  );
  const setLayer = useCallback((node: HTMLDivElement | null) => {
    overlayRef.current.layer = node;
  }, []);
  const setAxis = useCallback((node: SVGLineElement | null) => {
    overlayRef.current.axis = node;
  }, []);
  const setReadout = useCallback((node: HTMLSpanElement | null) => {
    overlayRef.current.readout = node;
  }, []);
  const setThumb = useCallback((node: HTMLDivElement | null) => {
    overlayRef.current.thumb = node;
  }, []);
  const setFill = useCallback((node: HTMLDivElement | null) => {
    overlayRef.current.fill = node;
  }, []);

  const isLiveShown = view !== "still";
  // With an exploded still the angle still only serves the live view; without one it is the rest too.
  const angleHidden = explodedStill ? cn(isStatic && "hidden", "motion-still:hidden", view === "live" && "opacity-0") : view === "live" && "opacity-0";

  return (
    <Grid className={cn("gap-y-12", className)}>
      <figure
        data-anatomy-state={state}
        className="col-span-4 md:col-span-8 lg:col-span-8 lg:col-start-5 lg:row-start-1"
      >
        <FigureLabel index={figureIndex} title={figureTitle} aside={color.name} />
        <div
          ref={plateRef}
          className="relative mt-4 aspect-square overflow-hidden ground-stone [--leader:1.75rem] md:mt-5 md:[--leader:2.5rem] lg:aspect-[16/10]"
        >
          {/* Corner marks of the sheet: the plate reads as a drawing, not a photograph's frame. */}
          <span aria-hidden="true" className="absolute top-3 left-3 size-3 border-t border-l border-line-strong" />
          <span aria-hidden="true" className="absolute top-3 right-3 size-3 border-t border-r border-line-strong" />
          <span aria-hidden="true" className="absolute bottom-3 left-3 size-3 border-b border-l border-line-strong" />
          <span aria-hidden="true" className="absolute right-3 bottom-3 size-3 border-r border-b border-line-strong" />

          {/* The still's own square, in the middle of the plate; the live canvas keeps its framing. */}
          <div className="absolute inset-y-0 left-1/2 aspect-square h-full -translate-x-1/2">
            {angleStill ? (
              <Image
                src={angleStill.src}
                alt={angleStill.alt}
                fill
                sizes="(min-width: 1024px) 40vw, 100vw"
                quality={90}
                draggable={false}
                className={cn("object-contain transition-opacity duration-base ease-out select-none", angleHidden)}
              />
            ) : null}
            {explodedStill ? (
              <div className={cn("absolute inset-0 motion-still:block", isStatic ? "block" : "hidden")}>
                <Image
                  src={explodedStill.src}
                  alt={explodedStill.alt}
                  fill
                  sizes="(min-width: 1024px) 40vw, 100vw"
                  quality={90}
                  draggable={false}
                  className="object-contain select-none"
                />
                {explodedStill.dots.map((dot) => {
                  const number = partNames.indexOf(dot.part) + 1;
                  return number > 0 ? (
                    <span key={dot.part} aria-hidden="true" className="absolute" style={{ left: `${dot.x}%`, top: `${dot.y}%` }}>
                      <PartCallout number={number} leader={partLeader(dot.part)} isActive={dot.part === activePart} mode="still" />
                    </span>
                  ) : null;
                })}
              </div>
            ) : null}
          </div>

          {model && restingStill ? (
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 transition-opacity ease-out motion-still:hidden",
                isLiveShown ? "opacity-100" : "opacity-0",
              )}
              style={{ transitionDuration: `${fadeMs}ms` }}
            >
              {stage.isLive && !isStatic ? (
                <AnatomyCanvas
                  descriptor={model}
                  colorKey={color.key}
                  dimensions={product.dimensions}
                  quality={quality}
                  parts={partNames}
                  channelRef={channelRef}
                  overlayRef={overlayRef}
                  isActive={stage.isVisible && isPageShown}
                  onFailure={handleFailure}
                  onReady={handleReady}
                  onLost={handleLost}
                />
              ) : null}
              <svg className="absolute inset-0 size-full overflow-visible">
                <line
                  ref={setAxis}
                  className="stroke-accent-line"
                  strokeWidth={1}
                  strokeDasharray="16 4 3 4"
                  vectorEffect="non-scaling-stroke"
                  style={{ opacity: 0 }}
                />
              </svg>
              <div ref={setLayer} className="group/dots absolute inset-0">
                {parts.map((entry, index) => (
                  <span key={entry.part} ref={dotRefs.get(entry.part)} className="absolute top-0 left-0" style={PARKED}>
                    <PartCallout
                      number={index + 1}
                      leader={partLeader(entry.part)}
                      isActive={entry.part === activePart}
                      mode="live"
                      order={index}
                    />
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        {model ? (
          <ExplodeScale
            readoutRef={setReadout}
            fillRef={setFill}
            thumbRef={setThumb}
            restsApart={explodedStill !== null}
            isStatic={isStatic}
            className={cn(
              "mt-4 transition-opacity duration-slow ease-out md:mt-5",
              isLiveShown || (isStatic && explodedStill) ? "opacity-100" : "opacity-0",
              explodedStill ? "motion-still:opacity-100" : "motion-still:hidden",
              isStatic && !explodedStill && "invisible",
            )}
          />
        ) : null}
      </figure>

      <div className="col-span-4 flex flex-col md:col-span-8 lg:col-span-4 lg:col-start-1 lg:row-start-1">
        <PartsList parts={parts} activePart={activePart} onHover={setActivePart} className="lg:pt-[0.0625rem]" />
        {aside ? <div className="mt-8 lg:mt-auto lg:pt-10">{aside}</div> : null}
      </div>
    </Grid>
  );
}
