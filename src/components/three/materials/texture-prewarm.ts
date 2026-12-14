import type { TextureReply, TextureRequest } from "./texture-protocol";
import type { TexturePixels, TextureRecipe } from "./texture-recipe";

/**
 * Builds textures ahead of the models that use them, in the texture worker, so a model mounts with
 * its pixels ready: the texture cache takes them (takePrimed) instead of running the recipe on the
 * main thread, where the walnut grain alone would block the page for over half a second.
 *
 * - One worker per page, started by the first request and ended after WORKER_IDLE_MS with nothing
 *   to do; a later request starts a new one.
 * - When the worker cannot start (no module workers, a content security policy) or fails, what it
 *   still owed and every later request is built on the main thread instead, one recipe per task:
 *   slower, with the same pixels (the recipes are the same code).
 * - prewarmTextures never rejects and never waits longer than PREWARM_TIMEOUT_MS: a model waits for
 *   it only to mount without a long task, and a texture still missing then is built where needed.
 *
 * This module stays small and free of three.js and the recipes, so a stage can preload its model
 * from outside its canvas chunk; the recipes load only if the main thread has to build them.
 */
const PREWARM_TIMEOUT_MS = 8_000;
const WORKER_IDLE_MS = 30_000;

const RESOLVED: Promise<void> = Promise.resolve();

interface Delivery {
  promise: Promise<void>;
  resolve: () => void;
}

/** Pixels built ahead, waiting for the texture cache. */
const primed = new Map<string, TexturePixels>();
/** Keys the cache has asked for: those textures exist for the rest of the page, so never build them again. */
const consumed = new Set<string>();
/** Keys on their way, from the worker or the main-thread fallback; each is delivered once. */
const deliveries = new Map<string, Delivery>();
/** Keys each worker request still owes, by request id. */
const requests = new Map<number, string[]>();

let worker: Worker | null = null;
/** Why the worker is out for the rest of the visit, or null while it can still be used. */
let workerFailure: string | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let nextRequestId = 1;
const warned = new Set<string>();

/**
 * Starts building the textures with these keys (recipe keys of texture-registry.ts) and resolves
 * once they are all ready to take, or after PREWARM_TIMEOUT_MS. Keys already built, ready or on
 * their way are not built again.
 */
export function prewarmTextures(keys: readonly string[]): Promise<void> {
  const waits: Promise<void>[] = [];
  const missing: string[] = [];
  for (const key of new Set(keys)) {
    if (consumed.has(key) || primed.has(key)) continue;
    const onItsWay = deliveries.get(key);
    if (onItsWay) {
      waits.push(onItsWay.promise);
      continue;
    }
    waits.push(awaitDelivery(key));
    missing.push(key);
  }
  if (missing.length > 0) dispatch(missing);
  if (waits.length === 0) return RESOLVED;
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, PREWARM_TIMEOUT_MS);
    void Promise.all(waits).then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * The pixels built ahead for `key`, handed over once: the texture cache keeps the texture from
 * then on. Marks the key as built either way, so a late answer for it is dropped, not kept.
 */
export function takePrimed(key: string): TexturePixels | undefined {
  consumed.add(key);
  const pixels = primed.get(key);
  primed.delete(key);
  return pixels;
}

/**
 * Development only: says once per key that a recipe the worker serves ran on the main thread, and
 * why, so a texture plan that misses a texture shows up in the console instead of as a long task.
 */
export function warnBuiltOnMainThread(key: string): void {
  if (process.env.NODE_ENV === "production" || warned.has(key)) return;
  warned.add(key);
  const reason =
    workerFailure !== null
      ? `the texture worker is unavailable (${workerFailure})`
      : deliveries.has(key)
        ? "the texture worker had not delivered it yet"
        : "no texture plan prewarmed it (texture-plan.ts)";
  console.warn(`[textures] built on the main thread: ${key}, ${reason}`);
}

function awaitDelivery(key: string): Promise<void> {
  let resolve = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  deliveries.set(key, { promise, resolve });
  return promise;
}

/** Delivers a key: its pixels, if any and still wanted, become takeable; its waiters resume. */
function settle(key: string, pixels?: TexturePixels): void {
  const delivery = deliveries.get(key);
  if (!delivery) return;
  deliveries.delete(key);
  if (pixels && !consumed.has(key)) primed.set(key, pixels);
  delivery.resolve();
}

function dispatch(keys: string[]): void {
  const target = workerFailure === null ? startWorker() : null;
  if (!target) {
    void buildOnMainThread(keys);
    return;
  }
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  const id = nextRequestId;
  nextRequestId += 1;
  requests.set(id, [...keys]);
  const request: TextureRequest = { id, keys };
  target.postMessage(request);
}

function startWorker(): Worker | null {
  if (worker) return worker;
  try {
    // One expression, as written: Turbopack finds `new Worker(new URL(...))` and bundles the
    // worker as its own chunk (node_modules/next/dist/docs/app/guides/lazy-loading.md).
    worker = new Worker(new URL("./texture-worker.ts", import.meta.url), { type: "module" });
  } catch (error) {
    fail(`it could not start: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
  worker.addEventListener("message", handleReply);
  worker.addEventListener("error", handleError);
  worker.addEventListener("messageerror", handleError);
  return worker;
}

function handleReply(event: MessageEvent<TextureReply>): void {
  const reply = event.data;
  const owed = requests.get(reply.id);
  if ("done" in reply) {
    requests.delete(reply.id);
    // Nothing more comes for this request: anything it did not answer settles empty.
    owed?.forEach((key) => settle(key));
    if (requests.size === 0) stopWhenIdle();
    return;
  }
  const index = owed ? owed.indexOf(reply.key) : -1;
  if (owed && index >= 0) owed.splice(index, 1);
  // A recipe that failed in the worker settles empty: the cache runs it where it is needed, and
  // if it throws there too the model's error boundary reports it as it always did.
  settle(reply.key, "error" in reply ? undefined : { data: reply.data, width: reply.width, height: reply.height });
}

function handleError(event: Event): void {
  // Handled: the page builds its textures itself from now on.
  event.preventDefault();
  const message = (event as ErrorEvent).message;
  fail(message ? `it failed: ${message}` : "it failed to load or run");
}

/** Takes the worker out for the rest of the visit and builds what it still owed on the main thread. */
function fail(reason: string): void {
  workerFailure = reason;
  worker?.terminate();
  worker = null;
  const owed = [...requests.values()].flat();
  requests.clear();
  if (owed.length > 0) void buildOnMainThread(owed);
}

function stopWhenIdle(): void {
  if (idleTimer !== null) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (requests.size > 0) return;
    worker?.terminate();
    worker = null;
  }, WORKER_IDLE_MS);
}

/** The fallback: the same recipes on the main thread, one per task, so no task holds two of them. */
async function buildOnMainThread(keys: readonly string[]): Promise<void> {
  let workerRecipe: (key: string) => TextureRecipe | null;
  try {
    ({ workerRecipe } = await import("./texture-registry"));
  } catch {
    keys.forEach((key) => settle(key));
    return;
  }
  for (const key of keys) {
    await nextTask();
    const recipe = workerRecipe(key);
    if (!deliveries.has(key) || !recipe || consumed.has(key)) {
      settle(key);
      continue;
    }
    warnBuiltOnMainThread(key);
    let pixels: TexturePixels | undefined;
    try {
      pixels = recipe.create();
    } catch {
      // As in the worker: the cache runs it again where it is needed and reports the error there.
    }
    settle(key, pixels);
  }
}

function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
