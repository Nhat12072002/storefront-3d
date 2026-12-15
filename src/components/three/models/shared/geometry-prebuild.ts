/**
 * Builds a model's geometry ahead of its components, one piece per task while the page is idle,
 * so mounting a stage never builds a whole model in one long task. The components then take the
 * pieces from here by key instead of building them (useDisposable, useDisposableRecord).
 *
 * - One entry per task: each waits for its own `scheduler.postTask` background task, or idle
 *   callback (timeout IDLE_TIMEOUT_MS), and the next is only scheduled once it is done. A stepped
 *   entry takes one task per step.
 * - A piece is shared: every mounted component with its key holds the same one (two stages of one
 *   model, as a product page's live view and its Anatomy, build it once). The store disposes it
 *   once nobody holds it and PREBUILT_TTL_MS has passed: a piece no stage took (it never mounted,
 *   or mounted with other keys), or one the last stage let go of (a stage that mounts again within
 *   that time takes it back without building).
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
 *
 * A piece too large for one short task gives `steps` instead: a generator doing the same work,
 * pausing (yielding) between parts and returning the same value. Each step gets its own task; the
 * component runs the same generator through (completeSteps), so both build the very same thing.
 */
export type GeometryPlanEntry = { key: string } & ({ build: () => unknown } | { steps: () => Iterator<void, unknown, undefined> });

/** How long a prebuilt piece nobody holds waits for a component before it is disposed. */
export const PREBUILT_TTL_MS = 30_000;
/** The longest an idle callback may wait for an idle period before it runs anyway. */
const IDLE_TIMEOUT_MS = 500;

const RESOLVED: Promise<void> = Promise.resolve();

interface Prebuilt {
  value: unknown;
  /** Mounted components holding the value. */
  holders: number;
  /** The disposal pending while nobody holds the value. */
  expiry: ReturnType<typeof setTimeout> | null;
}

interface QueuedEntry {
  entry: GeometryPlanEntry;
  done: () => void;
  /** A stepped build under way; the entry stays at the head of the queue until it is finished. */
  steps?: Iterator<void, unknown, undefined>;
}

const prebuilt = new Map<string, Prebuilt>();
/** Keys waiting for their task, each with the promise that settles once it is built (or skipped). */
const queued = new Map<string, Promise<void>>();
const queue: QueuedEntry[] = [];
/** How many mounted components hold a value of their own (one they built) under each key. */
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

/**
 * A mounted component holds `value` under `key`; returns the release, for its unmount. While a key
 * is held no prebuild builds it again.
 *
 * - The prebuilt value is shared: each holder counts, and the release of the last one leaves it
 *   to the store, which disposes it PREBUILT_TTL_MS later unless a component holds it again.
 * - Any other value (the component found nothing prebuilt and built its own) is the component's:
 *   the release disposes it.
 */
export function holdPrebuilt(key: string, value: unknown): () => void {
  const shared = prebuilt.get(key);
  if (shared && shared.value === value) {
    shared.holders += 1;
    if (shared.expiry !== null) clearTimeout(shared.expiry);
    shared.expiry = null;
    return once(() => {
      shared.holders -= 1;
      if (shared.holders === 0) expireLater(key, shared);
    });
  }
  held.set(key, (held.get(key) ?? 0) + 1);
  return once(() => {
    const count = (held.get(key) ?? 1) - 1;
    if (count > 0) held.set(key, count);
    else held.delete(key);
    disposeValue(value);
  });
}

/** Runs a stepped build to its end in one go: what a component does when nothing was prebuilt. */
export function completeSteps<T>(steps: Iterator<void, T, undefined>): T {
  for (;;) {
    const result = steps.next();
    if (result.done) return result.value;
  }
}

function isHeld(key: string): boolean {
  return (held.get(key) ?? 0) > 0;
}

/** A release that only counts the first time it is called. */
function once(release: () => void): () => void {
  let isReleased = false;
  return () => {
    if (isReleased) return;
    isReleased = true;
    release();
  };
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

/** One entry, or one step of a stepped entry, per task; the next task is scheduled only when this one has finished. */
function runNext(): void {
  const next = queue[0];
  if (next && advance(next)) {
    queue.shift();
    queued.delete(next.entry.key);
    next.done();
  }
  if (queue.length > 0) scheduleTask(runNext);
  else isPumping = false;
}

/** This task's share of an entry; true once the entry is finished: built, skipped or failed. */
function advance(next: QueuedEntry): boolean {
  const { entry } = next;
  // A component that mounted meanwhile built the piece itself; building it (any further) would be
  // waste. A stepped build dropped half way leaves only plain arrays behind, nothing on the GPU.
  if (isHeld(entry.key) || prebuilt.has(entry.key)) return true;
  try {
    if ("build" in entry) {
      store(entry.key, entry.build());
      return true;
    }
    next.steps ??= entry.steps();
    const result = next.steps.next();
    if (!result.done) return false;
    store(entry.key, result.value);
  } catch {
    // Left to the component: it builds the piece as it mounts and its error boundary reports it.
  }
  return true;
}

function store(key: string, value: unknown): void {
  const entry: Prebuilt = { value, holders: 0, expiry: null };
  prebuilt.set(key, entry);
  expireLater(key, entry);
}

/** Disposes a piece nobody holds once PREBUILT_TTL_MS has passed, unless a component holds it by then. */
function expireLater(key: string, entry: Prebuilt): void {
  entry.expiry = setTimeout(() => {
    entry.expiry = null;
    if (entry.holders > 0 || prebuilt.get(key) !== entry) return;
    prebuilt.delete(key);
    disposeValue(entry.value);
  }, PREBUILT_TTL_MS);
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
