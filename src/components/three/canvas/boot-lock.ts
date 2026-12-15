/**
 * One live stage boots at a time across the page.
 *
 * Booting a canvas (texture uploads, a few dozen shader programs, the first shadow passes) is
 * main-thread and GPU work in many small slices. Two stages booting together (the hero and One
 * turn, a viewer opened while a section scrolls in) would interleave their slices, so each would
 * take twice as long and the frames of whichever is already visible would stutter. The lock queues
 * boots first come, first served.
 *
 * A holder that never gives the lock back (a boot stuck on a GPU that stopped answering) loses it
 * after BOOT_LOCK_TIMEOUT_MS, so the next stage is never kept waiting for long.
 */
export const BOOT_LOCK_TIMEOUT_MS = 6000;

type Grant = (release: () => void) => void;

const queue: Grant[] = [];
let isHeld = false;

function grantNext(): void {
  const next = queue.shift();
  if (!next) {
    isHeld = false;
    return;
  }
  isHeld = true;
  let isReleased = false;
  const release = () => {
    if (isReleased) return;
    isReleased = true;
    clearTimeout(timer);
    grantNext();
  };
  const timer = setTimeout(release, BOOT_LOCK_TIMEOUT_MS);
  next(release);
}

/**
 * Resolves with a release function once every earlier caller has released (or timed out). Call it
 * once the boot is done; calling it again does nothing. A caller that gives up while still waiting
 * should release as soon as the lock resolves, so its turn passes straight on.
 */
export function acquireBootLock(): Promise<() => void> {
  return new Promise((resolve) => {
    queue.push(resolve);
    if (!isHeld) grantNext();
  });
}
