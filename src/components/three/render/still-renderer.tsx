"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import type { RenderCaptureOptions, StillCapture } from "./render-capture";
import type { ProductRenderInput } from "./render-input";

const ProductRenderScene = dynamic(() => import("./product-render-scene").then((module) => module.ProductRenderScene), {
  ssr: false,
});

/**
 * Longest one still may take, from mounting the scene to the encoded file: far more than a still
 * needs (a few seconds), so only a stalled scene runs into it (a lost context, a tab left in the
 * background, where the browser stops drawing).
 */
export const STILL_TIMEOUT_MS = 120_000;

const TIMEOUT_MESSAGE = "The picture took too long to draw. Keep this tab in front while it renders.";

/** Whether this browser can draw the scene at all: the store's 3D needs WebGL 2. */
export function canRenderStills(): boolean {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}

export interface StillRendererProps {
  input: ProductRenderInput;
  capture: RenderCaptureOptions;
  /** The encoded still. Called once, unless onFailed was. */
  onRendered: (blob: Blob) => void;
  /** The scene failed or stalled, or the browser could not encode the file. */
  onFailed: (error: Error) => void;
}

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Draws one still of a product, as scripts/render-images.ts does, in the page itself: the same
 * scene (ProductRenderScene) at the output size, supersampled, captured once it has settled. The
 * canvas sits outside the viewport and the accessibility tree, in a portal so no transformed parent
 * moves it in. Mount one per still, with a new key each time: the scene settles once.
 */
export function StillRenderer({ input, capture, onRendered, onFailed }: StillRendererProps) {
  const callbacksRef = useRef({ onRendered, onFailed });
  const isSettledRef = useRef(false);

  useEffect(() => {
    callbacksRef.current = { onRendered, onFailed };
  });

  const settle = (outcome: { blob: Blob } | { error: Error }) => {
    if (isSettledRef.current) return;
    isSettledRef.current = true;
    if ("blob" in outcome) callbacksRef.current.onRendered(outcome.blob);
    else callbacksRef.current.onFailed(outcome.error);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (isSettledRef.current) return;
      isSettledRef.current = true;
      callbacksRef.current.onFailed(new Error(TIMEOUT_MESSAGE));
    }, STILL_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const handleReady = (still: StillCapture) => {
    still(capture).then(
      (blob) => settle({ blob }),
      (error: unknown) => settle({ error: asError(error) }),
    );
  };

  return createPortal(
    <div
      aria-hidden="true"
      inert
      data-still-renderer=""
      className="pointer-events-none fixed top-0 right-full"
    >
      <ProductRenderScene input={input} onReady={handleReady} onError={(error) => settle({ error: asError(error) })} />
    </div>,
    document.body,
  );
}
