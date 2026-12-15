"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";

/**
 * Lowers a canvas's pixel ratio while its frames run slow, and raises it again once they run fast,
 * for stages that scrub continuously (One turn): fill rate is what a weak GPU runs out of first.
 *
 * Frame time is read as the time between consecutive rendered frames. A demand canvas idles between
 * bursts of motion, and those gaps say nothing about its speed, so only frames that follow another
 * closely count. Over every two seconds of such frames, a median above SLOW_MS steps the cap down
 * (1.25, then 1); a median below FAST_MS steps it back up. A 60 Hz display never shows a frame
 * faster than 16.7 ms, so there a lowered cap holds until the stage remounts; a faster display
 * can earn it back.
 */
export const DPR_STEPS = [1.25, 1] as const;

const SLOW_MS = 20;
const FAST_MS = 12;
const WINDOW_MS = 2000;
/** A longer gap means the canvas idled in between: not a frame time. */
const GAP_MS = 100;

export interface AdaptiveDprProps {
  /** The current cap (one of DPR_STEPS), or null for the quality tier's full range. */
  cap: number | null;
  onCapChange: (cap: number | null) => void;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

export function AdaptiveDpr({ cap, onCapChange }: AdaptiveDprProps) {
  const samples = useRef<number[]>([]);
  const sampledMs = useRef(0);

  useFrame((_, delta) => {
    const ms = delta * 1000;
    if (ms <= 0 || ms > GAP_MS) return;
    samples.current.push(ms);
    sampledMs.current += ms;
    if (sampledMs.current < WINDOW_MS) return;
    const typical = median(samples.current);
    samples.current = [];
    sampledMs.current = 0;
    const step = cap === null ? -1 : DPR_STEPS.indexOf(cap as (typeof DPR_STEPS)[number]);
    if (typical > SLOW_MS && step < DPR_STEPS.length - 1) onCapChange(DPR_STEPS[step + 1]);
    else if (typical < FAST_MS && step >= 0) onCapChange(step === 0 ? null : DPR_STEPS[step - 1]);
  });

  return null;
}
