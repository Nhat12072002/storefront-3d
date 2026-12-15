/**
 * The site-wide budget of live WebGL canvases.
 *
 * Every canvas is a WebGL context with its own copy of each texture, buffer and shader program, and
 * mobile browsers start dropping contexts after a handful, so at most MAX_LIVE_CANVASES run at
 * once. A stage asks for a slot when it nears the viewport and gives it back when it scrolls far
 * away or unmounts. A stage without a slot keeps its still and waits in line (first come, first
 * served); it goes live as soon as a slot frees.
 *
 * Stages also say whether they are on screen. A stage near the viewport but off screen holds a
 * slot only on credit: while a stage on screen waits, the oldest such holder is evicted (it shows
 * its still and waits in line again), so a canvas nobody can see never keeps a stage the shopper
 * is looking at on its still. A stage on screen is never evicted, and a freed slot goes to the
 * stage on screen that has waited longest, else to the one that has waited longest.
 *
 * A tiny external store: React reads it through useSyncExternalStore (see use-canvas-slot.ts).
 */
export const MAX_LIVE_CANVASES = 2;

/** Holders in the order they were granted (a Set keeps insertion order): the oldest comes first. */
const granted = new Set<string>();
const waiting: string[] = [];
/** On screen or not, for holders and waiters alike; unknown counts as on screen. */
const visibility = new Map<string, boolean>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function isOnScreen(id: string): boolean {
  return visibility.get(id) ?? true;
}

/** The stage on screen that has waited longest, else the one that has waited longest; taken out of line. */
function nextWaiter(): string | undefined {
  const onScreen = waiting.findIndex(isOnScreen);
  return waiting.splice(Math.max(onScreen, 0), 1)[0];
}

function grantWaiting() {
  while (granted.size < MAX_LIVE_CANVASES && waiting.length > 0) {
    const next = nextWaiter();
    if (next !== undefined) granted.add(next);
  }
}

/**
 * Moves slots from holders off screen to waiting stages on screen, oldest first on both sides. An
 * evicted holder waits again, at the back of the line. True when a slot changed hands.
 */
function rebalance(): boolean {
  let hasChanged = false;
  for (const id of [...waiting]) {
    if (!isOnScreen(id)) continue;
    const evicted = [...granted].find((holder) => !isOnScreen(holder));
    if (evicted === undefined) break;
    granted.delete(evicted);
    waiting.push(evicted);
    waiting.splice(waiting.indexOf(id), 1);
    granted.add(id);
    hasChanged = true;
  }
  return hasChanged;
}

export function requestCanvasSlot(id: string, isVisible = true): void {
  if (granted.has(id) || waiting.includes(id)) return;
  visibility.set(id, isVisible);
  if (granted.size < MAX_LIVE_CANVASES) granted.add(id);
  else {
    waiting.push(id);
    rebalance();
  }
  notify();
}

export function releaseCanvasSlot(id: string): void {
  visibility.delete(id);
  const queued = waiting.indexOf(id);
  if (queued >= 0) waiting.splice(queued, 1);
  if (!granted.delete(id) && queued < 0) return;
  grantWaiting();
  notify();
}

/**
 * Records whether the stage `id` is on screen. A waiting stage that comes on screen takes the slot
 * of a holder off screen, and a holder that leaves the screen hands its slot to a waiting stage on
 * screen; otherwise nothing moves.
 */
export function setCanvasSlotVisibility(id: string, isVisible: boolean): void {
  if (!granted.has(id) && !waiting.includes(id)) return;
  if (isOnScreen(id) === isVisible) return;
  visibility.set(id, isVisible);
  if (rebalance()) notify();
}

export function hasCanvasSlot(id: string): boolean {
  return granted.has(id);
}

export function subscribeCanvasSlots(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Number of canvases holding a slot right now (diagnostics and the dev page). */
export function liveCanvasCount(): number {
  return granted.size;
}
