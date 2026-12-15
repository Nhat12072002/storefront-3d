"use client";

import { createContext, useContext } from "react";

/**
 * What a managed canvas tells the scene inside it (ManagedCanvas provides it within <Canvas>).
 * Outside a managed canvas (the still renderer, the calibration board) the defaults apply: always
 * active, one compile key for the whole life of the canvas.
 */
export interface CanvasRuntime {
  /** The compile gate's key: it changes when the scene's programs may change (a new colour or finish). */
  compileKey: string;
  /** Frames may be drawn: the stage is on screen, its page visible and its shaders compiled. */
  isActive: boolean;
}

const DEFAULT_RUNTIME: CanvasRuntime = { compileKey: "", isActive: true };

export const CanvasRuntimeContext = createContext<CanvasRuntime>(DEFAULT_RUNTIME);

export function useCanvasRuntime(): CanvasRuntime {
  return useContext(CanvasRuntimeContext);
}
