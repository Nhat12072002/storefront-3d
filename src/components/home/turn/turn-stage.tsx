"use client";

import { ArrowDown } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";

import { useMotionPaused } from "@/components/motion/motion-pause-store";
import { SplitReveal } from "@/components/motion/split-reveal";
import { EASE } from "@/components/motion/tokens";
import { useStaticMotion } from "@/components/motion/use-static-motion";
import { useSmoothScroll } from "@/components/providers/smooth-scroll";
import { focusScrollTarget } from "@/components/providers/smooth-scroll-anchors";
import type { StillReason } from "@/components/three/canvas/capabilities";
import { useLiveStage, type StageFailure } from "@/components/three/canvas/use-live-stage";
import { preloadModel } from "@/components/three/models/prepare-model";
import type { PlatterSpeed } from "@/components/three/turn/platter-spin";
import { createTurnChannel } from "@/components/three/turn/turn-channel";
import { ICON_PROPS } from "@/components/ui/icon";
import { Container, groundClass } from "@/components/ui/layout";
import { SectionLabel } from "@/components/ui/section-label";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils";

import { PlatterControl } from "./platter-control";
import { TurnBuyPanel } from "./turn-buy-panel";
import { TurnChapters } from "./turn-chapters";
import { TURN_COPY, TURN_SECTION_ID, TURN_STOPS } from "./turn-config";
import { TurnContactSheet } from "./turn-contact-sheet";
import { TurnDial } from "./turn-dial";
import { preloadTurnCanvas, TurnLive } from "./turn-live";
import { TurnRuler } from "./turn-ruler";
import { SHORT_VIEWPORT_QUERY, STILL } from "./turn-still-classes";
import type { TurnStageProps } from "./turn-types";
import { useTurnDriver, type TurnFrameInfo } from "./use-turn-driver";

/**
 * still: the stills show (first paint, and wherever live 3D does not run);
 * fading: the live canvas, drawn at the current angle, fades in over the still;
 * live: the stills are hidden and the canvas shows the turn.
 */
type TurnView = "still" | "fading" | "live";

/**
 * What the section shows, on the section for styles and tests: the resting layout, the stills
 * waiting for a canvas, the stills turned by the scroll (no live 3D on this device or visit), or
 * the live canvas.
 */
type TurnState = "static" | "still" | "flipbook" | "live";

const STAGE_KEY = "home-turn";
/** Reasons that keep the stills for the whole visit: the scroll turns them instead (the flipbook). */
const FLIPBOOK_REASONS: ReadonlySet<StillReason> = new Set(["no-model", "no-webgl", "save-data", "low-power", "context-lost", "load-error"]);
/** The flipbook's cut between two stills: quick, so the turn reads as one object, not a slideshow. */
const STILL_FADE_MS = 160;
/** The canvas fades in slowly over a still of the same pose, and quickly over a different one so two poses never ghost. */
const MATCHED_FADE_MS = 900;
const UNMATCHED_FADE_MS = 300;
const MATCHED_DEGREES = 2;
/** The platter spins down on its own after this long without a scroll, a pointer or a key in the section. */
const AUTO_STOP_MS = 12_000;
/** The closing wipe over Add to cart, once the turn has come round to 360°. */
const WIPE_MS = 420;
const WIPE_AT_THETA = 359.5;
/** The ring of the dial draws in once the frame is this far into view. */
const DRAW_THRESHOLD = 0.4;
/** The last chapter has no view of its own; at rest its facts move into the buy panel. */
const LAST_CHAPTER = TURN_STOPS.length - 1;
const RESTING_HIDDEN: ReadonlySet<number> = new Set([LAST_CHAPTER]);
const DIAL_STOPS = TURN_STOPS.map((stop) => stop.theta);
const SPIN_ONCE_KEY = "sotto:turn-spun";
const WIPE_ONCE_KEY = "sotto:turn-wiped";

/** A canvas that failed this visit is not tried again until the next one: the flipbook takes over. */
let hasFailedThisVisit = false;
/** Once-per-visit marks when the tab refuses sessionStorage. */
const doneThisPage = new Set<string>();

function isDoneThisVisit(key: string): boolean {
  if (doneThisPage.has(key)) return true;
  try {
    return window.sessionStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

function markDoneThisVisit(key: string): void {
  doneThisPage.add(key);
  try {
    window.sessionStorage.setItem(key, "1");
  } catch {
    // Remembered for this page only.
  }
}

/** Degrees between two angles on the circle (360 and 0 are the same picture). */
function angleBetween(a: number, b: number): number {
  return Math.abs(((((a - b) % 360) + 540) % 360) - 180);
}

const WIPE_EASING = `cubic-bezier(${EASE.inOut.join(",")})`;

/**
 * One turn's client island: the pinned frame, its instruments and the buy panel. The scroll turns
 * the product once round (useTurnDriver); the stage shows the live canvas where the device can
 * run it and the rendered stills everywhere else, the nearest still following the chapters. The
 * resting layout (reduced motion, no scripting, short screens) is decided by CSS at first paint
 * (turn-still-classes.ts); this component only stops its listeners there.
 */
export function TurnStage({ index, headingId, product, model, finishes, initialFinish, stillsColor, stills, chapters }: TurnStageProps) {
  const trackRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const wipeRef = useRef<HTMLSpanElement>(null);
  // Where the scroll leaves the turn's goal for the live canvas (a mutable object, never state).
  const channelRef = useRef(createTurnChannel());
  const [chapter, setChapter] = useState(0);
  const [finishKey, setFinishKey] = useState(initialFinish);
  const [speed, setSpeed] = useState<PlatterSpeed>("stop");
  const [view, setView] = useState<TurnView>("still");
  const [fadeMs, setFadeMs] = useState(MATCHED_FADE_MS);
  const [isFrameSeen, setIsFrameSeen] = useState(false);

  const isReducedMotion = useReducedMotion();
  const isShortViewport = useMediaQuery(SHORT_VIEWPORT_QUERY);
  // Nothing to turn (no live model and no still): the resting layout for everyone.
  const isRestOnly = model === null && stills.length === 0;
  const isStatic = isRestOnly || isReducedMotion || isShortViewport;
  const isStaticMotion = useStaticMotion();
  const [isMotionPaused] = useMotionPaused();
  const { scrollTo } = useSmoothScroll();

  const stage = useLiveStage(stageRef, { hasModel: model !== null && !isShortViewport && !hasFailedThisVisit, resetKey: STAGE_KEY });
  const { reportFailure: reportStageFailure } = stage;
  const isLive = view === "live";
  const platterSpeed: PlatterSpeed = isLive ? speed : "stop";

  const finish = finishes.find((option) => option.key === finishKey) ?? finishes[0];
  const activeChapter = chapters[chapter] ?? chapters[0];
  // The still of the current stop, or the hero still where that view is not rendered yet.
  const stopTheta = (TURN_STOPS[chapter]?.theta ?? 0) % 360;
  const activeStill = stills.find((still) => still.theta === stopTheta) ?? stills[0];
  const liveAlt = finish && activeChapter ? `${product.name} in ${finish.name}, ${activeChapter.side} view` : "";

  const state: TurnState = isStatic
    ? "static"
    : view !== "still"
      ? "live"
      : stage.reason !== null && FLIPBOOK_REASONS.has(stage.reason)
        ? "flipbook"
        : "still";

  const chapterLabels = useMemo(() => chapters.map((entry) => entry.label), [chapters]);
  const rulerStops = useMemo(
    () => TURN_STOPS.map((stop, position) => ({ theta: stop.theta, label: chapters[position]?.label ?? "" })),
    [chapters],
  );
  const chapterFor = useCallback(
    (theta: number) => {
      const position = TURN_STOPS.findIndex((stop) => stop.theta === theta);
      const owner = chapters[position];
      return owner ? { index: position, chapter: owner } : null;
    },
    [chapters],
  );

  const playWipe = useCallback(() => {
    const band = wipeRef.current;
    if (!band || isDoneThisVisit(WIPE_ONCE_KEY)) return;
    markDoneThisVisit(WIPE_ONCE_KEY);
    band.animate(
      [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)", offset: 0.5 }, { clipPath: "inset(0 0 0 100%)" }],
      { duration: WIPE_MS, easing: WIPE_EASING },
    );
  }, []);

  /** Spins the platter up at 33⅓ once per visit, when the turn starts with the live view running. */
  const startOnce = useCallback(() => {
    if (isStaticMotion || isMotionPaused || isDoneThisVisit(SPIN_ONCE_KEY)) return;
    markDoneThisVisit(SPIN_ONCE_KEY);
    setSpeed("33");
  }, [isStaticMotion, isMotionPaused]);

  const lastFrame = useRef<TurnFrameInfo | null>(null);

  const handleFrame = (info: TurnFrameInfo) => {
    lastFrame.current = info;
    if (isLive && info.isPinned && info.sample.chapter === 0) startOnce();
    if (!isStaticMotion && finish?.isAvailable && info.sample.theta >= WIPE_AT_THETA) playWipe();
  };

  const { control, readoutRef, sliderRef, thumbRef, fillRef, arcRef, indexRef } = useTurnDriver({
    track: trackRef,
    channelRef,
    stops: TURN_STOPS,
    chapterLabels,
    isEnabled: !isStatic,
    onChapter: setChapter,
    onFrame: handleFrame,
  });

  // The fade over the still runs its course, then the canvas takes over (and the turn may start the platter).
  useEffect(() => {
    if (view !== "fading") return;
    const timer = window.setTimeout(() => {
      setView("live");
      const frame = lastFrame.current;
      if (frame?.isPinned && frame.sample.chapter === 0) startOnce();
    }, fadeMs);
    return () => window.clearTimeout(timer);
  }, [view, fadeMs, startOnce]);

  const handleReady = useCallback(() => {
    // Long over the same pose, short over a different one (the still waits at the chapter's stop).
    const shownTheta = activeStill?.theta ?? 0;
    setFadeMs(angleBetween(channelRef.current.theta, shownTheta) <= MATCHED_DEGREES ? MATCHED_FADE_MS : UNMATCHED_FADE_MS);
    setView((current) => (current === "still" ? "fading" : current));
  }, [activeStill]);

  const handleLost = useCallback(() => setView("still"), []);

  const handleFailure = useCallback(
    (failure: StageFailure) => {
      hasFailedThisVisit = true;
      reportStageFailure(failure);
    },
    [reportStageFailure],
  );

  // Near the viewport (live, or waiting for a canvas slot): fetch the chunk and prepare the model
  // (textures in a worker, geometry a piece per task), so the first live frame does not wait.
  const isNear = stage.isLive || stage.reason === "waiting";
  useEffect(() => {
    if (!isNear || !model) return;
    preloadTurnCanvas();
    preloadModel(model, finishKey, product.dimensions);
  }, [isNear, model, finishKey, product.dimensions]);

  /** A new finish: its colourway starts preparing before the model asks for it. */
  const chooseFinish = (key: string) => {
    if (model && isNear) preloadModel(model, key, product.dimensions);
    setFinishKey(key);
  };

  // The ring of the dial draws itself once, when the frame comes into view.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || isFrameSeen) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setIsFrameSeen(true);
      },
      { threshold: DRAW_THRESHOLD },
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, [isFrameSeen]);

  // A spinning platter stops itself after a while with no scroll, pointer or key in the section.
  useEffect(() => {
    if (platterSpeed === "stop") return;
    const section = trackRef.current;
    let lastInputAt = performance.now();
    let timer = 0;
    const touch = () => {
      lastInputAt = performance.now();
    };
    const check = () => {
      const idle = performance.now() - lastInputAt;
      if (idle >= AUTO_STOP_MS) setSpeed("stop");
      else timer = window.setTimeout(check, AUTO_STOP_MS - idle);
    };
    timer = window.setTimeout(check, AUTO_STOP_MS);
    window.addEventListener("scroll", touch, { passive: true });
    section?.addEventListener("pointerdown", touch);
    section?.addEventListener("pointermove", touch, { passive: true });
    section?.addEventListener("keydown", touch);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", touch);
      section?.removeEventListener("pointerdown", touch);
      section?.removeEventListener("pointermove", touch);
      section?.removeEventListener("keydown", touch);
    };
  }, [platterSpeed]);

  /** Skip the turn: land past the track and hand the focus to the next section's heading. */
  const skipTurn = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const track = trackRef.current;
    if (!track) return;
    const next = track.nextElementSibling?.querySelector<HTMLElement>("h2");
    if (next) focusScrollTarget(next);
    // A jump, not a glide: the point is to get past, and a glide would spin the turn through.
    scrollTo(track.getBoundingClientRect().bottom + window.scrollY, { immediate: true });
  };

  if (!finish || !activeChapter) return null;

  const isDialDrawn = isFrameSeen || isStaticMotion;
  const showsStillNote = view === "still" && finish.key !== stillsColor.key && stills.length > 0;

  return (
    <section
      ref={trackRef}
      id={TURN_SECTION_ID}
      aria-labelledby={headingId}
      data-ground="blueprint"
      data-turn-state={state}
      data-turn-rest={isRestOnly ? "" : undefined}
      className={cn(
        groundClass("blueprint"),
        "relative h-[calc(100svh+var(--turn-scroll))] overflow-x-clip [--turn-scroll:160svh] md:[--turn-scroll:200svh]",
        STILL.track,
      )}
    >
      <div ref={frameRef} className={cn("sticky top-0 flex h-svh flex-col pt-header", STILL.frame)}>
        <Container className={cn("flex min-h-0 flex-1 flex-col pb-4 md:pb-6 lg:pb-8", STILL.content)}>
          <div className="flex min-h-11 items-center justify-between gap-6 border-b border-line">
            <SectionLabel index={index} title={TURN_COPY.label} />
            {/* The section's first stop for the keyboard. Its target does not exist on purpose: the
                page's anchor handler stays out, and this one lands past the whole track. */}
            <a
              href={`#${TURN_SECTION_ID}-end`}
              onClick={skipTurn}
              className={cn(
                "group/skip inline-flex min-h-11 items-center gap-2 type-label text-fg-muted transition-colors duration-base ease-out hover:text-fg",
                STILL.hidden,
              )}
            >
              {TURN_COPY.skip}
              <ArrowDown {...ICON_PROPS} className="size-3.5 transition-transform duration-base ease-out group-hover/skip:translate-y-0.5" />
            </a>
          </div>

          <div
            className={cn(
              "mt-3 flex min-h-0 flex-1 flex-col gap-y-3 md:mt-6 md:gap-y-4",
              "lg:mt-8 lg:grid lg:grid-cols-12 lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-x-gutter lg:gap-y-6",
              // A laptop's short screen: a smaller heading and tighter spacing keep the column in the frame.
              "lg:[@media(max-height:45rem)]:mt-5 lg:[@media(max-height:45rem)]:gap-y-4",
              STILL.body,
            )}
          >
            <div className="lg:col-span-5 lg:row-start-1">
              <SplitReveal as="h2" id={headingId} className="max-w-[16ch] text-headline lg:[@media(max-height:45rem)]:text-title">
                {TURN_COPY.title}
              </SplitReveal>
              {/* A laptop's short screen keeps the frame for the chapter and the buy panel: the intro goes. */}
              <p
                className={cn(
                  "mt-4 hidden max-w-[44ch] text-body text-fg-muted md:block lg:mt-5 lg:[@media(max-height:50rem)]:hidden",
                  STILL.hidden,
                )}
              >
                {TURN_COPY.intro}
              </p>
              <p className={cn("mt-6 hidden max-w-[44ch] text-lead text-fg-muted", STILL.block)}>
                {TURN_COPY.staticIntro(stills.length)}
              </p>
            </div>

            <TurnChapters
              chapters={chapters}
              active={chapter}
              restingHidden={RESTING_HIDDEN}
              className="order-3 lg:order-none lg:col-span-5 lg:row-start-2 lg:self-center xl:col-span-4"
            />

            <div className="order-2 flex min-h-0 flex-1 flex-col lg:order-none lg:col-span-7 lg:col-start-6 lg:row-span-3 lg:row-start-1">
              <figure
                ref={stageRef}
                className={cn("relative min-h-0 flex-1 [container-type:size] max-md:max-h-[46svh]", STILL.hidden)}
              >
                {/* The square of the still, centred in the space left; the dial reaches 12% past it, so
                    the square takes 1/1.12 of that space and the dial meets its edges. */}
                <div className="absolute inset-0 m-auto size-[calc(min(100cqw,100cqh)/1.12)]">
                  <TurnDial
                    stops={DIAL_STOPS}
                    chapter={chapter}
                    isDrawn={isDialDrawn}
                    arcRef={arcRef}
                    indexRef={indexRef}
                  />
                  <div className={cn("absolute inset-0", isLive && "opacity-0")}>
                    {stills.map((still) => {
                      const isActive = still === activeStill;
                      return (
                        <Image
                          key={still.theta}
                          src={still.src}
                          alt={isActive ? (view === "still" ? still.alt : liveAlt) : ""}
                          fill
                          sizes="(min-width: 1024px) 50vw, 100vw"
                          quality={90}
                          draggable={false}
                          className={cn("object-contain transition-opacity ease-out select-none", isActive ? "opacity-100" : "opacity-0")}
                          style={{ transitionDuration: `${STILL_FADE_MS}ms` }}
                        />
                      );
                    })}
                  </div>
                  {model ? (
                    <TurnLive
                      stage={{ ...stage, reportFailure: handleFailure }}
                      model={model}
                      colorKey={finish.key}
                      dimensions={product.dimensions}
                      channelRef={channelRef}
                      platterSpeed={platterSpeed}
                      isShown={view !== "still"}
                      fadeMs={fadeMs}
                      onReady={handleReady}
                      onLost={handleLost}
                    />
                  ) : null}
                </div>
                {showsStillNote ? (
                  <figcaption className="absolute bottom-0 left-0 type-label text-fg-muted">
                    {TURN_COPY.shownIn(stillsColor.name)}
                  </figcaption>
                ) : null}
              </figure>

              <div className={cn("mt-2 md:mt-3 lg:mt-4", STILL.hidden)}>
                <div className="flex min-h-11 items-center justify-between gap-4">
                  <p aria-hidden="true" className="flex items-baseline gap-2.5 type-label text-fg-muted">
                    <span>{TURN_COPY.readout}</span>{" "}
                    <span className="type-figure text-title leading-none text-fg">
                      <span ref={readoutRef}>000</span>°
                    </span>
                  </p>
                  {isLive ? <PlatterControl speed={speed} onChange={setSpeed} className="animate-fade" /> : null}
                </div>
                <TurnRuler
                  stops={rulerStops}
                  control={control}
                  sliderRef={sliderRef}
                  thumbRef={thumbRef}
                  fillRef={fillRef}
                  initialValueText={`0 degrees, ${chapterLabels[0] ?? ""}`}
                  className="md:mt-2"
                />
              </div>

              <TurnContactSheet
                stills={stills}
                chapterFor={chapterFor}
                colorName={stillsColor.name}
                className={cn("hidden", STILL.grid)}
              />
            </div>

            <TurnBuyPanel
              product={product}
              finishes={finishes}
              finish={finish}
              onFinish={chooseFinish}
              restingFacts={chapters[LAST_CHAPTER]?.facts ?? []}
              wipeRef={wipeRef}
              className="order-4 mt-auto lg:order-none lg:col-span-5 lg:row-start-3 lg:mt-0 xl:col-span-4"
            />
          </div>
        </Container>
      </div>
    </section>
  );
}
