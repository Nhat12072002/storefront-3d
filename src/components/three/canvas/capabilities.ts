/**
 * What a device can afford for live 3D. Every stage asks before it mounts a canvas; any "no"
 * keeps the rendered still on screen, which is the same picture without the motion.
 *
 * Client only: call these from effects or event handlers, never during render.
 */

/** Why a stage shows its still instead of a live canvas (exposed as `data-still-reason`). */
export type StillReason =
  | "pending" // not decided yet (server render, hydration, first effect)
  | "no-model" // the product has no 3D descriptor
  | "no-webgl" // no hardware-accelerated WebGL 2
  | "save-data" // the visitor asked the browser to save data
  | "low-power" // little memory or few cores
  | "reduced-motion" // prefers-reduced-motion: reduce
  | "far" // scrolled far from the viewport; the canvas was released
  | "waiting" // two canvases are already live elsewhere on the page
  | "context-lost" // the GPU dropped the WebGL context
  | "load-error"; // the model or a shader failed

/** Device limits below which a phone or laptop keeps the still (navigator.deviceMemory buckets). */
const MIN_DEVICE_MEMORY_GB = 4;
const MIN_LOGICAL_CORES = 4;

interface NavigatorHints {
  connection?: { saveData?: boolean };
  deviceMemory?: number;
}

let webglSupport: boolean | null = null;

/**
 * Hardware-accelerated WebGL 2 (three.js renders WebGL 2 only). `failIfMajorPerformanceCaveat`
 * refuses software rasterisers (SwiftShader, llvmpipe), which would turn a product shot into a
 * slideshow. The probe context is released at once and the answer cached for the page.
 */
export function hasHardwareWebGL(): boolean {
  if (webglSupport !== null) return webglSupport;
  try {
    const probe = document.createElement("canvas");
    const context = probe.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    webglSupport = context !== null;
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webglSupport = false;
  }
  return webglSupport;
}

function navigatorHints(): NavigatorHints {
  return navigator as Navigator & NavigatorHints;
}

export function isSaveDataOn(): boolean {
  return navigatorHints().connection?.saveData === true;
}

/** Few cores or little memory: entry-level phones and old laptops. Unknown values count as capable. */
export function isLowPowerDevice(): boolean {
  const { deviceMemory } = navigatorHints();
  if (deviceMemory !== undefined && deviceMemory < MIN_DEVICE_MEMORY_GB) return true;
  const cores = navigator.hardwareConcurrency;
  return cores > 0 && cores < MIN_LOGICAL_CORES;
}

/** First device-level reason to keep the still, or null when live 3D may run here. */
export function deviceStillReason(): Extract<StillReason, "no-webgl" | "save-data" | "low-power"> | null {
  if (isSaveDataOn()) return "save-data";
  if (isLowPowerDevice()) return "low-power";
  if (!hasHardwareWebGL()) return "no-webgl";
  return null;
}
