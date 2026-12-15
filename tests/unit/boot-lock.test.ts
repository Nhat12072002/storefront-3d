import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * One stage boots at a time. A fresh module per test (the queue is module state) and fake timers
 * for the holder that never gives the lock back.
 */

type BootLock = typeof import("@/components/three/canvas/boot-lock");

let lock: BootLock;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  lock = await import("@/components/three/canvas/boot-lock");
});

afterEach(() => {
  vi.useRealTimers();
});

/** Acquires the lock and records, in `order`, when it is granted. */
function acquire(name: string, order: string[]): Promise<() => void> {
  return lock.acquireBootLock().then((release) => {
    order.push(name);
    return release;
  });
}

describe("boot lock", () => {
  it("grants the first caller at once", async () => {
    const order: string[] = [];
    await acquire("hero", order);
    expect(order).toEqual(["hero"]);
  });

  it("grants callers one at a time, first come first served", async () => {
    const order: string[] = [];
    const hero = acquire("hero", order);
    const turn = acquire("turn", order);
    const viewer = acquire("viewer", order);
    await vi.advanceTimersByTimeAsync(0);
    expect(order).toEqual(["hero"]);

    (await hero)();
    await vi.advanceTimersByTimeAsync(0);
    expect(order).toEqual(["hero", "turn"]);

    (await turn)();
    await vi.advanceTimersByTimeAsync(0);
    expect(order).toEqual(["hero", "turn", "viewer"]);
    (await viewer)();
  });

  it("ignores a second release from the same holder", async () => {
    const order: string[] = [];
    const hero = await acquire("hero", order);
    const turn = acquire("turn", order);
    const viewer = acquire("viewer", order);

    hero();
    hero();
    await vi.advanceTimersByTimeAsync(0);
    // The repeated release did not pass "turn"'s turn on to "viewer".
    expect(order).toEqual(["hero", "turn"]);

    (await turn)();
    await vi.advanceTimersByTimeAsync(0);
    expect(order).toEqual(["hero", "turn", "viewer"]);
    (await viewer)();
  });

  it("takes the lock from a holder that never gives it back", async () => {
    const order: string[] = [];
    const hero = await acquire("hero", order);
    void acquire("turn", order);

    await vi.advanceTimersByTimeAsync(lock.BOOT_LOCK_TIMEOUT_MS - 1);
    expect(order).toEqual(["hero"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(order).toEqual(["hero", "turn"]);

    // The late release of the timed-out holder changes nothing.
    hero();
    const viewer = acquire("viewer", order);
    await vi.advanceTimersByTimeAsync(0);
    expect(order).toEqual(["hero", "turn"]);
    await vi.advanceTimersByTimeAsync(lock.BOOT_LOCK_TIMEOUT_MS);
    expect(order).toEqual(["hero", "turn", "viewer"]);
    (await viewer)();
  });

  it("is free again once every holder has released", async () => {
    const order: string[] = [];
    (await acquire("hero", order))();
    (await acquire("turn", order))();
    await acquire("viewer", order);
    expect(order).toEqual(["hero", "turn", "viewer"]);
  });
});
