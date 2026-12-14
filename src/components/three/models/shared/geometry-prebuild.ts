/**
 * Builds a model's geometry ahead of its components, one piece per task while the page is idle,
 * so mounting a stage never builds a whole model in one long task. The components then take the
 * pieces from here by key instead of building them (useDisposable, useDisposableRecord).
 *
 * - One entry per task: each waits for its own `scheduler.postTask` background task, or idle
 *   callback (timeout IDLE_TIMEOUT_MS), and the next is only scheduled once it is done.
 * - A piece is handed over once. One nobody takes within PREBUILT_TTL_MS (the stage never
 *   mounted, or mounted with other keys) is disposed.
 * - Keys a mounted component holds are not built again: a colour change that only swaps the
 *   plinth's grain rebuilds the plinth, not the arm the model already shows.
 *
 * Free of three.js and React: a stage can preload its model from outside its canvas chunk.
 */

/**
 * One piece of a model's geometry that can be built ahead of its component.
 *
 * `key` is exactly the key the component passes to useDisposable or useDisposableRecord for the
 * same resource (for example `${turntableLayoutKey(layout)}:platter`): the component takes the
 * prebuilt value by that key, and a key that differs only costs the prebuild. `build` returns
 * exactly what the component's factory would: a disposable or a record of disposables.
 */
export interface GeometryPlanEntry {
  key: string;
  build: () => unknown;
}

/** How long a prebuilt piece waits for its component before it is disposed. */
export const PREBUILT_TTL_MS = 30_000;
/** The longest an idle callback may wait for an idle period before it runs anyway. */
const IDLE_TIMEOUT_MS = 500;

const RESOLVED: Promise<void> = Promise.resolve();

interface Prebuilt {
  value: unknown;
  expiry: ReturnType<typeof setTimeout>;
}

interface QueuedEntry {
  entry: GeometryPlanEntry;
  done: () => void;
}

const prebuilt = new Map<string, Prebuilt>();
/** Keys waiting for their task, each with the promise that settles once it is built (or skipped). */
const queued = new Map<string, Promise<void>>();
const queue: QueuedEntry[] = [];
/** How many mounted components hold each key. */
const held = new Map<string, number>();
let isPumping = false;

/**
 * Builds the entries not already built, waiting or held, one per task, and resolves once every
 * entry of the plan is available (including those another plan had already queued). Never rejects:
 * an entry that throws is left to its component, which builds it as it mounts and reports the error.
 */
export function prebuildGeometry(entries: readonly GeometryPlanEntry[]): Promise<void> {
  const waits: Promise<void>[] = [];
  for (const entry of entries) {
    if (prebuilt.has(entry.key) || isHeld(entry.key)) continue;
    waits.push(queued.get(entry.key) ?? enqueue(entry));
  }
  return waits.length === 0 ? RESOLVED : Promise.all(waits).then(() => undefined);
}

/** Whether a mount with this key would find its piece without building it: ready, on its way, or already shown. */
export function isGeometryAvailable(key: string): boolean {
  return prebuilt.has(key) || queued.has(key) || isHeld(key);
}

/**
 * The value prebuilt under `key`, left in place. A component reads it while it renders and holds
 * it once mounted (holdPrebuilt): a render React throws away must not lose the piece.
 */
export function peekPrebuilt<T>(key: string): T | undefined {
  return prebuilt.get(key)?.value as T | undefined;
}

/** Takes the value prebuilt under `key`, once: a second take finds nothing. */
export function takePrebuilt<T>(key: string): T | undefined {
  const entry = prebuilt.get(key);
  if (!entry) return undefined;
  clearTimeout(entry.expiry);
  prebuilt.delete(key);
  return entry.value as T;
}

/**
 * A mounted component holds `value` under `key`: if it is the prebuilt one, the store lets go of
 * it (the component disposes it from now on), and while it is held no prebuild builds the key
 * again. Returns the release, for the component's unmount.
 */
export function holdPrebuilt(key: string, value: unknown): () => void {
  if (prebuilt.get(key)?.value === value) takePrebuilt(key);
  held.set(key, (held.get(key) ?? 0) + 1);
  return () => {
    const count = (held.get(key) ?? 1) - 1;
    if (count > 0) held.set(key, count);
    else held.delete(key);
  };
}

function isHeld(key: string): boolean {
  return (held.get(key) ?? 0) > 0;
}

function enqueue(entry: GeometryPlanEntry): Promise<void> {
  const promise = new Promise<void>((done) => queue.push({ entry, done }));
  queued.set(entry.key, promise);
  if (!isPumping) {
    isPumping = true;
    scheduleTask(runNext);
  }
  return promise;
}

/** One entry per task; the next task is scheduled only when this one has finished. */
function runNext(): void {
  const next = queue.shift();
  if (next) {
    const { entry, done } = next;
    // A component that mounted meanwhile built the piece itself; building it again would be waste.
    if (!isHeld(entry.key) && !prebuilt.has(entry.key)) store(entry);
    queued.delete(entry.key);
    done();
  }
  if (queue.length > 0) scheduleTask(runNext);
  else isPumping = false;
}

function store(entry: GeometryPlanEntry): void {
  let value: unknown;
  try {
    value = entry.build();
  } catch {
    // Left to the component: it builds the piece as it mounts and its error boundary reports it.
    return;
  }
  const expiry = setTimeout(() => {
    if (prebuilt.get(entry.key)?.value !== value) return;
    prebuilt.delete(entry.key);
    disposeValue(value);
  }, PREBUILT_TTL_MS);
  prebuilt.set(entry.key, { value, expiry });
}

interface Disposable {
  dispose(): void;
}

function isDisposable(value: unknown): value is Disposable {
  return typeof value === "object" && value !== null && typeof (value as Partial<Disposable>).dispose === "function";
}

/** Disposes a piece built for useDisposable (a disposable) or useDisposableRecord (a record of them). */
function disposeValue(value: unknown): void {
  if (isDisposable(value)) {
    value.dispose();
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const item of Object.values(value)) if (isDisposable(item)) item.dispose();
  }
}

interface TaskScheduler {
  postTask(callback: () => void, options: { priority: "background" }): Promise<unknown>;
}

function scheduleTask(task: () => void): void {
  const scheduler = (globalThis as { scheduler?: Partial<TaskScheduler> }).scheduler;
  if (typeof scheduler?.postTask === "function") {
    void scheduler.postTask(task, { priority: "background" });
    return;
  }
  if (typeof globalThis.requestIdleCallback === "function") {
    globalThis.requestIdleCallback(task, { timeout: IDLE_TIMEOUT_MS });
    return;
  }
  setTimeout(task, 0);
}
