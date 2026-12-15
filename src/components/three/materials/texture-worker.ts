/// <reference lib="webworker" />

import { answerTextureRequest, type TextureRequest } from "./texture-protocol";

/**
 * The texture worker: builds procedural textures off the main thread, where the largest (the
 * walnut grain, the record label's print) would each block the page for hundreds of
 * milliseconds. texture-prewarm.ts starts it with `new Worker(new URL(...))`, which Turbopack
 * bundles as a chunk of its own; everything it imports must stay free of three.js, React and the
 * DOM (eslint.config.mjs enforces it for the worker-safe modules).
 */
declare const self: DedicatedWorkerGlobalScope;

self.addEventListener("message", (event: MessageEvent<TextureRequest>) => {
  answerTextureRequest(event.data, (reply, transfer) => self.postMessage(reply, transfer));
});
