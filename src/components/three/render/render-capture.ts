/**
 * Handshake between a render page and scripts/render-images.ts.
 *
 * The page sets `window.__RENDER_STATE__` to "ready" once the scene has settled (or "error" with
 * `__RENDER_ERROR__`). The script then calls `window.__RENDER_CAPTURE__`, which downsamples the
 * supersampled WebGL canvas into an image of the output size, optionally over an opaque ground,
 * and returns it encoded as a data URL.
 */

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

/** Registers `window.__RENDER_CAPTURE__` for the given canvas. */
export function installRenderCapture({ source, width, height, background }: CaptureTarget) {
  window.__RENDER_CAPTURE__ = async ({ type, quality }) => {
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
    if (!blob) throw new Error(`The browser could not encode ${type}`);
    return readAsDataUrl(blob);
  };
}
