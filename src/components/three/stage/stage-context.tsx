"use client";

import { createContext, useContext, useMemo, useRef, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";

/**
 * Per-canvas stage state shared by models, lights and shadows.
 *
 * - `deterministic`: the canvas renders a still for the image pipeline. Animations jump to their
 *   end state, nothing depends on time, and the scene reports when it has settled.
 * - `requestShadowUpdate`: contact shadows are only re-rendered when something moved (explode,
 *   a model mounting), not on every frame of a camera orbit.
 */
export interface StageContextValue {
  deterministic: boolean;
  /** Incremented every time a part of the scene moved; contact shadows compare against it. */
  shadowEpoch: { current: number };
  requestShadowUpdate: () => void;
}

const StageContext = createContext<StageContextValue | null>(null);

export function StageProvider({ deterministic, children }: { deterministic: boolean; children: ReactNode }) {
  const invalidate = useThree((state) => state.invalidate);
  const shadowEpoch = useRef(0);
  const value = useMemo<StageContextValue>(
    () => ({
      deterministic,
      shadowEpoch,
      requestShadowUpdate: () => {
        shadowEpoch.current += 1;
        invalidate();
      },
    }),
    [deterministic, invalidate],
  );
  return <StageContext value={value}>{children}</StageContext>;
}

const FALLBACK_CONTEXT: StageContextValue = {
  deterministic: false,
  shadowEpoch: { current: 0 },
  requestShadowUpdate: () => undefined,
};

export function useStage(): StageContextValue {
  return useContext(StageContext) ?? FALLBACK_CONTEXT;
}
