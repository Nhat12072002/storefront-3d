import { describe, expect, it } from "vitest";

import { createMemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { slideWindow } from "@/lib/rate-limit/sliding-window";

const WINDOW = { limit: 3, windowMs: 1_000 };

describe("sliding window", () => {
  it("accepts up to the limit and stores the live hits plus the new one", () => {
    expect(slideWindow([], 5_000, WINDOW)).toEqual({ ok: true, hits: [5_000], expiresAt: 6_000 });
    expect(slideWindow([4_200, 4_500], 5_000, WINDOW)).toEqual({ ok: true, hits: [4_200, 4_500, 5_000], expiresAt: 6_000 });
  });

  it("refuses at the limit until the oldest hit leaves the window", () => {
    expect(slideWindow([4_200, 4_500, 4_900], 5_000, WINDOW)).toEqual({ ok: false, retryAfterMs: 200 });
    // At exactly one window after the oldest hit, that hit no longer counts.
    expect(slideWindow([4_200, 4_500, 4_900], 5_200, WINDOW)).toMatchObject({ ok: true, hits: [4_500, 4_900, 5_200] });
  });

  it("drops hits that left the window", () => {
    expect(slideWindow([1_000, 2_000, 3_900], 4_000, WINDOW)).toEqual({ ok: true, hits: [3_900, 4_000], expiresAt: 5_000 });
  });

  it("refuses everything when the limit is below one", () => {
    expect(slideWindow([], 5_000, { limit: 0, windowMs: 1_000 })).toEqual({ ok: false, retryAfterMs: 1_000 });
  });

  it("keeps hits sorted when another instance's clock ran ahead", () => {
    expect(slideWindow([4_900, 5_100], 5_000, WINDOW)).toEqual({ ok: true, hits: [4_900, 5_000, 5_100], expiresAt: 6_100 });
    expect(slideWindow([5_300, 5_400, 5_500], 5_000, WINDOW)).toEqual({ ok: false, retryAfterMs: 1_000 });
  });

  it("waits for the right hit when the limit was lowered under stored hits", () => {
    expect(slideWindow([4_100, 4_200, 4_300, 4_400], 4_500, { limit: 2, windowMs: 1_000 })).toEqual({
      ok: false,
      retryAfterMs: 800,
    });
  });
});

describe("memory rate-limit store", () => {
  it("accepts the limit, refuses the rest, and lets callers back in as the window slides", async () => {
    const store = createMemoryRateLimitStore();
    const outcomes = [];
    for (const now of [0, 100, 200, 300, 400]) outcomes.push(await store.hit("key", WINDOW, now));
    expect(outcomes.map((outcome) => outcome.ok)).toEqual([true, true, true, false, false]);
    expect(outcomes[3]).toEqual({ ok: false, retryAfterMs: 700 });
    expect(outcomes[4]).toEqual({ ok: false, retryAfterMs: 600 });

    // Refused calls were not recorded: one slot frees up as soon as the first hit leaves the window.
    expect(await store.hit("key", WINDOW, 1_000)).toEqual({ ok: true, retryAfterMs: 0 });
    expect(await store.hit("key", WINDOW, 1_050)).toEqual({ ok: false, retryAfterMs: 50 });
  });

  it("counts every key on its own", async () => {
    const store = createMemoryRateLimitStore();
    const options = { limit: 1, windowMs: 1_000 };
    expect((await store.hit("a", options, 0)).ok).toBe(true);
    expect((await store.hit("b", options, 0)).ok).toBe(true);
    expect((await store.hit("a", options, 1)).ok).toBe(false);
  });

  it("forgets the least recently used keys beyond its size", async () => {
    const store = createMemoryRateLimitStore(2);
    const options = { limit: 1, windowMs: 60_000 };
    await store.hit("first", options, 0);
    await store.hit("second", options, 1);
    await store.hit("first", options, 2); // refused, but marks "first" as recently used
    await store.hit("third", options, 3);
    expect((await store.hit("first", options, 4)).ok).toBe(false);
    expect((await store.hit("second", options, 5)).ok).toBe(true);
  });
});
