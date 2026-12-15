"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";

import { installRenderCapture, setRenderState, type StillCapture } from "./render-capture";
import { decodeRenderInput, productRenderInputSchema, RENDER_INPUT_PARAM, type RenderAnchor } from "./render-input";

const ProductRenderScene = dynamic(() => import("./product-render-scene").then((module) => module.ProductRenderScene), {
  ssr: false,
});

function handleReady(capture: StillCapture, anchors: readonly RenderAnchor[]) {
  installRenderCapture(capture, anchors);
  setRenderState("ready");
}

function handleError(error: unknown) {
  setRenderState("error", error);
}

/** Reads the encoded input from the URL and mounts the still scene (browser only), for scripts/render-images.ts. */
export function ProductRenderClient() {
  const searchParams = useSearchParams();
  const encoded = searchParams.get(RENDER_INPUT_PARAM);
  const input = useMemo(() => decodeRenderInput(encoded, productRenderInputSchema), [encoded]);

  useEffect(() => {
    if (input) setRenderState("loading");
    else setRenderState("error", "Missing or invalid render input");
  }, [input]);

  if (!input) return <p className="p-6 font-mono text-sm">Missing or invalid render input.</p>;
  return <ProductRenderScene input={input} onReady={handleReady} onError={handleError} />;
}
