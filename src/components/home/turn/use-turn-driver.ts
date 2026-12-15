"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";

import { useSmoothScroll } from "@/components/providers/smooth-scroll";
import { progressForTheta, sampleTurn, type TurnSample, type TurnStop } from "@/components/three/turn/dwell-curve";
import {
  stepFollower,
  TURN_FOLLOW_TIME,
  TURN_MAX_FRAME_DELTA,
  writeTurnGoal,
  type Follower,
  type TurnChannel,
} from "@/components/three/turn/turn-channel";
import { useScrollProgress, type ScrollProgressFrame } from "@/hooks/use-scroll-progress";
import { clamp } from "@/lib/utils";

import type { TurnRulerControl } from "./turn-ruler";

/**
 * One turn's scroll driver. On every scroll frame (one requestAnimationFrame per scroll or resize
 * event, while the track is near the viewport) it turns the track's progress into the turn's goal
 * (sampleTurn), writes it to the channel the live canvas reads, and asks the canvas for a frame.
 * React hears only when the chapter changes, five times a turn.
 *
 * The page's instruments (readout, ruler thumb, dial arc and index, the slider's values) follow
 * the goal with the camera's own spring, written straight to the DOM in the same frames and only
 * when they change. On mount, and again when a route hidden in <Activity> shows again, the driver
 * reads the scroll position afresh, so a reload, a hash jump or Back lands on the right angle.
 *
 * No gsap.ticker and no ScrollTrigger pin: the frame pins with position: sticky, and under reduced
 * motion (no Lenis) the section takes its resting layout anyway.
 */

export interface TurnFrameInfo {
  sample: TurnSample;
  /** 0..1 through the track's scroll length. */
  progress: number;
  /** The frame is pinned: the track's top has passed the viewport's and its end has not. */
  isPinned: boolean;
}

export interface TurnDriverOptions {
  track: RefObject<HTMLElement | null>;
  /** Where the goal goes, for the live canvas (which leaves its invalidate there). */
  channelRef: RefObject<TurnChannel>;
  stops: readonly TurnStop[];
  /** Chapter labels, for the slider's spoken value ("90 degrees, Arm"). */
  chapterLabels: readonly string[];
  /** False in the resting layout: nothing is listened to. */
  isEnabled: boolean;
  onChapter: (chapter: number) => void;
  /** Every scroll frame (keep it cheap: refs only, no state unless something flips). */
  onFrame?: (info: TurnFrameInfo) => void;
}

/** The ruler's control and the elements the driver writes every frame the shown angle changes. */
export interface TurnDriver {
  control: TurnRulerControl;
  /** The three digits of the readout ("090"). */
  readoutRef: RefObject<HTMLSpanElement | null>;
  sliderRef: RefObject<HTMLDivElement | null>;
  /** Full-width layer moved along the ruler. */
  thumbRef: RefObject<HTMLDivElement | null>;
  /** The ruler's filled length from 0. */
  fillRef: RefObject<HTMLDivElement | null>;
  /** The dial's arc from 000, drawn with pathLength 360. */
  arcRef: RefObject<SVGCircleElement | null>;
  /** The dial's index, turned about the dial's centre. */
  indexRef: RefObject<SVGGElement | null>;
}

/** Centre of the dial in its SVG box (turn-dial.tsx). */
const DIAL_CENTER = 500;
const FULL_TURN = 360;
/** A key's target counts as reached within this many degrees; until then keys step from it. */
const ARRIVED = 0.5;
/** A glide that never arrives (the visitor scrolled elsewhere) stops steering keys after this long. */
const PENDING_TTL_MS = 1500;

function formatTheta(whole: number): string {
  return String(whole).padStart(3, "0");
}

/** What the instruments show now, so each write happens only when its value changes. */
interface Shown {
  whole: number;
  chapter: number;
  position: number;
}

export function useTurnDriver({ track, channelRef, stops, chapterLabels, isEnabled, onChapter, onFrame }: TurnDriverOptions): TurnDriver {
  const { scrollTo } = useSmoothScroll();
  const readoutRef = useRef<HTMLSpanElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const arcRef = useRef<SVGCircleElement>(null);
  const indexRef = useRef<SVGGElement>(null);
  const sampleRef = useRef<TurnSample>({ theta: 0, elevation: stops[0]?.elevation ?? 0, chapter: 0, posterWeight: 1 });
  const chapterRef = useRef(0);
  const followerRef = useRef<Follower>({ value: 0, velocity: 0 });
  const shownRef = useRef<Shown>({ whole: -1, chapter: -1, position: -1 });
  const hasSampleRef = useRef(false);
  const pendingRef = useRef<{ theta: number; at: number } | null>(null);
  /** Starts the instruments' spring toward the channel's goal; set while the driver runs. */
  const followRef = useRef<(() => void) | null>(null);

  // The DOM writes of one shown angle, each only when its value changed.
  const writeInstruments = useCallback(
    (theta: number) => {
      const shown = shownRef.current;
      const position = Math.round(theta * 1000) / 1000;
      if (position !== shown.position) {
        shown.position = position;
        const share = position / FULL_TURN;
        if (thumbRef.current) thumbRef.current.style.transform = `translateX(${(share * 100).toFixed(3)}%)`;
        if (fillRef.current) fillRef.current.style.transform = `scaleX(${share.toFixed(5)})`;
        arcRef.current?.setAttribute("stroke-dashoffset", (FULL_TURN - position).toFixed(3));
        indexRef.current?.setAttribute("transform", `rotate(${position.toFixed(3)} ${DIAL_CENTER} ${DIAL_CENTER})`);
      }
      const whole = Math.round(theta);
      const chapter = chapterRef.current;
      if (whole !== shown.whole || chapter !== shown.chapter) {
        shown.whole = whole;
        shown.chapter = chapter;
        if (readoutRef.current) readoutRef.current.textContent = formatTheta(whole);
        const slider = sliderRef.current;
        if (slider) {
          slider.setAttribute("aria-valuenow", String(whole));
          slider.setAttribute("aria-valuetext", `${whole} degrees, ${chapterLabels[chapter] ?? ""}`);
        }
      }
    },
    [chapterLabels],
  );

  // The instruments' spring: one write a frame until it settles on the goal. A route hidden in
  // <Activity> cleans this up; showing it again reads the scroll afresh (the first frame snaps).
  useEffect(() => {
    if (!isEnabled) return;
    hasSampleRef.current = false;
    let frame = 0;
    let lastAt = 0;
    const step = () => {
      const now = performance.now();
      const delta = Math.min((now - lastAt) / 1000, TURN_MAX_FRAME_DELTA);
      lastAt = now;
      const follower = followerRef.current;
      const isMoving = stepFollower(follower, channelRef.current.theta, TURN_FOLLOW_TIME, delta);
      writeInstruments(follower.value);
      frame = isMoving ? requestAnimationFrame(step) : 0;
    };
    followRef.current = () => {
      if (frame !== 0) return;
      lastAt = performance.now();
      frame = requestAnimationFrame(step);
    };
    return () => {
      cancelAnimationFrame(frame);
      followRef.current = null;
    };
  }, [isEnabled, channelRef, writeInstruments]);

  useScrollProgress(
    track,
    ({ rect, viewportHeight }: ScrollProgressFrame) => {
      const distance = rect.height - viewportHeight;
      const progress = distance > 0 ? clamp(-rect.top / distance, 0, 1) : 0;
      const channel = channelRef.current;
      const sample = sampleTurn(progress, stops, sampleRef.current);
      if (writeTurnGoal(channel, sample)) channel.invalidate?.();

      if (sample.chapter !== chapterRef.current) {
        chapterRef.current = sample.chapter;
        onChapter(sample.chapter);
      }
      if (!hasSampleRef.current) {
        // The first reading lands at once: the page opens on its angle instead of turning to it.
        hasSampleRef.current = true;
        followerRef.current.value = sample.theta;
        followerRef.current.velocity = 0;
        writeInstruments(sample.theta);
      } else {
        followRef.current?.();
      }
      const pending = pendingRef.current;
      if (pending && Math.abs(pending.theta - sample.theta) < ARRIVED) pendingRef.current = null;
      onFrame?.({ sample, progress, isPinned: rect.top <= 0 && rect.bottom >= viewportHeight });
    },
    { isEnabled },
  );

  const baseTheta = useCallback(() => {
    const pending = pendingRef.current;
    if (pending && performance.now() - pending.at < PENDING_TTL_MS) return pending.theta;
    return channelRef.current.theta;
  }, [channelRef]);

  const scrollToTheta = useCallback(
    (theta: number, options: { immediate?: boolean } = {}) => {
      const element = track.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const distance = rect.height - window.innerHeight;
      if (distance <= 0) return;
      const goal = clamp(theta, 0, FULL_TURN);
      pendingRef.current = { theta: goal, at: performance.now() };
      const top = rect.top + window.scrollY;
      scrollTo(top + progressForTheta(goal, stops) * distance, { immediate: options.immediate });
    },
    [track, stops, scrollTo],
  );

  return { control: { baseTheta, scrollToTheta }, readoutRef, sliderRef, thumbRef, fillRef, arcRef, indexRef };
}
