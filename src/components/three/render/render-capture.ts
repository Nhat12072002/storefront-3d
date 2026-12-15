/**
 * Capturing a settled still, and the handshake between a render page and scripts/render-images.ts.
 *
 * createStillCapture downsamples the supersampled WebGL canvas into an image of the output size,
 * optionally over an opaque ground, and encodes it. The admin's picture renderer calls it directly
 * (ProductRenderScene's onReady). The render pages expose it to the script instead: they set
 * `window.__RENDER_STATE__` to "ready" once the scene has settled (or "error" with
 * `__RENDER_ERROR__`), and the script calls `window.__RENDER_CAPTURE__`, which returns the encoded
 * image as a data URL. When the input names parts (`anchors`), `window.__RENDER_ANCHORS__` holds
 * where each falls on the still by then.
 */
import type { RenderAnchor } from "./render-input";

export type RenderState = "loading" | "ready" | "error";

export interface RenderCaptureOptions {
  type: "image/webp" | "image/jpeg" | "image/png";
  /** Encoder quality, 0..1 (ignored for PNG). */
  quality: number;
}

declare global {
  interface Window {
    __RENDER_STATE__?: RenderState;
    __RENDER_ERROR__?: string;
    __RENDER_CAPTURE__?: (options: RenderCaptureOptions) => Promise<string>;
    __RENDER_ANCHORS__?: readonly RenderAnchor[];
  }
}

export function setRenderState(state: RenderState, error?: unknown) {
  window.__RENDER_STATE__ = state;
  if (error !== undefined) window.__RENDER_ERROR__ = error instanceof Error ? error.message : String(error);
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the encoded image"));
    reader.readAsDataURL(blob);
  });
}

export interface CaptureTarget {
  source: HTMLCanvasElement;
  width: number;
  height: number;
  /** Opaque ground drawn under the render; omitted keeps the alpha channel. */
  background?: string;
}

/** Encodes the still as it is now. Rejects when the browser cannot encode the asked type. */
export type StillCapture = (options: RenderCaptureOptions) => Promise<Blob>;

/** A capture of the given canvas at the output size. */
export function createStillCapture({ source, width, height, background }: CaptureTarget): StillCapture {
  return async ({ type, quality }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("2D canvas is not available");
    if (background) {
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
    // A browser that cannot encode the type falls back to PNG instead of failing: refuse that too.
    if (!blob || blob.type !== type) throw new Error(`This browser cannot encode ${type} pictures`);
    return blob;
  };
}

/** Registers `window.__RENDER_CAPTURE__` (data URLs) and the parts' positions for the script. */
export function installRenderCapture(capture: StillCapture, anchors: readonly RenderAnchor[]) {
  window.__RENDER_CAPTURE__ = async (options) => readAsDataUrl(await capture(options));
  window.__RENDER_ANCHORS__ = anchors;
}
