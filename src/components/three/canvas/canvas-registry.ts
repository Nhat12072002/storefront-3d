/**
 * The site-wide budget of live WebGL canvases.
 *
 * Every canvas is a WebGL context with its own copy of each texture, buffer and shader program, and
 * mobile browsers start dropping contexts after a handful, so at most MAX_LIVE_CANVASES run at
 * once. A stage asks for a slot when it nears the viewport and gives it back when it scrolls far
 * away or unmounts. A stage without a slot keeps its still and waits in line (first come, first
 * served); it goes live as soon as a slot frees.
 *
 * A tiny external store: React reads it through useSyncExternalStore (see use-canvas-slot.ts).
 */
export const MAX_LIVE_CANVASES = 2;

const granted = new Set<string>();
const waiting: string[] = [];
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function grantWaiting() {
  while (granted.size < MAX_LIVE_CANVASES && waiting.length > 0) {
    const next = waiting.shift();
    if (next !== undefined) granted.add(next);
  }
}

export function requestCanvasSlot(id: string): void {
  if (granted.has(id) || waiting.includes(id)) return;
  if (granted.size < MAX_LIVE_CANVASES) granted.add(id);
  else waiting.push(id);
  notify();
}

export function releaseCanvasSlot(id: string): void {
  const queued = waiting.indexOf(id);
  if (queued >= 0) waiting.splice(queued, 1);
  if (!granted.delete(id) && queued < 0) return;
  grantWaiting();
  notify();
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
