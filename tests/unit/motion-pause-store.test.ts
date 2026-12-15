import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The visit's pause flag, on a stand-in sessionStorage (the tests run in Node). A fresh module per
 * test, because the readers and the unsaved choice are module state, like on a page.
 */

type MotionPauseStore = typeof import("@/components/motion/motion-pause-store");

class MemoryStorage {
  readonly values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
}

/** A tab that refuses storage, as Safari's private mode used to and a full quota still does. */
class RefusingStorage {
  getItem(): string | null {
    throw new DOMException("The operation is insecure.", "SecurityError");
  }
  setItem(): void {
    throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
  }
  removeItem(): void {
    throw new DOMException("The operation is insecure.", "SecurityError");
  }
}

let store: MotionPauseStore;

async function loadWith(sessionStorage: MemoryStorage | RefusingStorage): Promise<void> {
  vi.resetModules();
  vi.stubGlobal("window", { sessionStorage });
  store = await import("@/components/motion/motion-pause-store");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the motion pause flag", () => {
  let storage: MemoryStorage;

  beforeEach(async () => {
    storage = new MemoryStorage();
    await loadWith(storage);
  });

  it("is off at the start of a visit", () => {
    expect(store.readMotionPaused()).toBe(false);
  });

  it("is kept in the tab's session under its key, and removed when motion resumes", () => {
    store.writeMotionPaused(true);
    expect(storage.values.get(store.MOTION_PAUSED_STORAGE_KEY)).toBe("1");
    expect(store.MOTION_PAUSED_STORAGE_KEY).toBe("sotto:motion-paused");
    expect(store.readMotionPaused()).toBe(true);

    store.writeMotionPaused(false);
    expect(storage.values.has(store.MOTION_PAUSED_STORAGE_KEY)).toBe(false);
    expect(store.readMotionPaused()).toBe(false);
  });

  it("survives a reload or a client navigation: a new page reads the same session", async () => {
    store.writeMotionPaused(true);
    await loadWith(storage);
    expect(store.readMotionPaused()).toBe(true);
  });

  it("tells every reader on the page, and stops telling one that unsubscribed", () => {
    const hero = vi.fn();
    const platter = vi.fn();
    store.subscribeMotionPaused(hero);
    const unsubscribe = store.subscribeMotionPaused(platter);

    store.writeMotionPaused(true);
    expect(hero).toHaveBeenCalledOnce();
    expect(platter).toHaveBeenCalledOnce();

    unsubscribe();
    store.writeMotionPaused(false);
    expect(hero).toHaveBeenCalledTimes(2);
    expect(platter).toHaveBeenCalledOnce();
  });

  it("reads anything but its own mark as not paused", () => {
    storage.setItem(store.MOTION_PAUSED_STORAGE_KEY, "true");
    expect(store.readMotionPaused()).toBe(false);
  });
});

describe("the motion pause flag in a tab that refuses storage", () => {
  beforeEach(async () => {
    await loadWith(new RefusingStorage());
  });

  it("reads as not paused instead of throwing", () => {
    expect(store.readMotionPaused()).toBe(false);
  });

  it("still holds the choice for this page and tells its readers", () => {
    const reader = vi.fn();
    store.subscribeMotionPaused(reader);

    store.writeMotionPaused(true);
    expect(store.readMotionPaused()).toBe(true);
    expect(reader).toHaveBeenCalledOnce();

    store.writeMotionPaused(false);
    expect(store.readMotionPaused()).toBe(false);
  });
});
