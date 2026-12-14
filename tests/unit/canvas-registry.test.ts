import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The live-canvas budget. A fresh module per test, because the holders and the line are module
 * state, like on a page.
 */

type CanvasRegistry = typeof import("@/components/three/canvas/canvas-registry");

let registry: CanvasRegistry;

beforeEach(async () => {
  vi.resetModules();
  registry = await import("@/components/three/canvas/canvas-registry");
});

function holders(...ids: string[]): string[] {
  return ids.filter((id) => registry.hasCanvasSlot(id));
}

describe("canvas registry", () => {
  it("grants two slots and keeps a third stage waiting", () => {
    expect(registry.MAX_LIVE_CANVASES).toBe(2);
    registry.requestCanvasSlot("hero");
    registry.requestCanvasSlot("turn");
    registry.requestCanvasSlot("viewer");

    expect(holders("hero", "turn", "viewer")).toEqual(["hero", "turn"]);
    expect(registry.liveCanvasCount()).toBe(2);
  });

  it("hands a freed slot to the stage that has waited longest", () => {
    registry.requestCanvasSlot("hero");
    registry.requestCanvasSlot("turn");
    registry.requestCanvasSlot("viewer");
    registry.requestCanvasSlot("gallery");

    registry.releaseCanvasSlot("hero");
    expect(holders("turn", "viewer", "gallery")).toEqual(["turn", "viewer"]);

    registry.releaseCanvasSlot("turn");
    expect(holders("viewer", "gallery")).toEqual(["viewer", "gallery"]);
  });

  it("hands a freed slot to a waiting stage on screen before older ones off screen", () => {
    registry.requestCanvasSlot("hero");
    registry.requestCanvasSlot("turn");
    registry.requestCanvasSlot("viewer", false);
    registry.requestCanvasSlot("gallery", true);

    registry.releaseCanvasSlot("hero");
    expect(holders("turn", "viewer", "gallery")).toEqual(["turn", "gallery"]);
  });

  it("takes a stage out of line when it gives up waiting", () => {
    registry.requestCanvasSlot("hero");
    registry.requestCanvasSlot("turn");
    registry.requestCanvasSlot("viewer");
    registry.requestCanvasSlot("gallery");

    registry.releaseCanvasSlot("viewer");
    registry.releaseCanvasSlot("hero");
    expect(holders("turn", "viewer", "gallery")).toEqual(["turn", "gallery"]);
  });

  it("ignores a second request from a stage that already holds or waits", () => {
    registry.requestCanvasSlot("hero");
    registry.requestCanvasSlot("hero");
    registry.requestCanvasSlot("turn");
    registry.requestCanvasSlot("viewer");
    registry.requestCanvasSlot("viewer");

    registry.releaseCanvasSlot("hero");
    expect(holders("turn", "viewer")).toEqual(["turn", "viewer"]);
    expect(registry.liveCanvasCount()).toBe(2);
  });

  it("evicts the oldest holder off screen for a stage on screen", () => {
    registry.requestCanvasSlot("hero", false);
    registry.requestCanvasSlot("turn", false);
    registry.requestCanvasSlot("viewer", true);

    expect(holders("hero", "turn", "viewer")).toEqual(["turn", "viewer"]);
  });

  it("never evicts for a stage that is off screen itself", () => {
    registry.requestCanvasSlot("hero", false);
    registry.requestCanvasSlot("turn", false);
    registry.requestCanvasSlot("viewer", false);

    expect(holders("hero", "turn", "viewer")).toEqual(["hero", "turn"]);
  });

  it("never evicts a holder that is on screen", () => {
    registry.requestCanvasSlot("hero", true);
    registry.requestCanvasSlot("turn", false);
    registry.requestCanvasSlot("viewer", true);
    expect(holders("hero", "turn", "viewer")).toEqual(["hero", "viewer"]);

    // Every holder is now on screen: the next stage waits.
    registry.requestCanvasSlot("gallery", true);
    expect(holders("hero", "viewer", "gallery")).toEqual(["hero", "viewer"]);
  });

  it("puts an evicted stage back in line, behind the stages already waiting", () => {
    registry.requestCanvasSlot("hero", true);
    registry.requestCanvasSlot("turn", true);
    registry.requestCanvasSlot("gallery", false);
    registry.setCanvasSlotVisibility("turn", false);
    registry.requestCanvasSlot("viewer", true);
    // "viewer" took the slot of "turn", which now waits behind "gallery".
    expect(holders("hero", "turn", "viewer", "gallery")).toEqual(["hero", "viewer"]);

    registry.releaseCanvasSlot("hero");
    expect(holders("turn", "viewer", "gallery")).toEqual(["viewer", "gallery"]);
    registry.releaseCanvasSlot("viewer");
    expect(holders("turn", "gallery")).toEqual(["turn", "gallery"]);
  });

  it("gives a waiting stage that comes on screen the slot of a holder off screen", () => {
    registry.requestCanvasSlot("hero", false);
    registry.requestCanvasSlot("turn", true);
    registry.requestCanvasSlot("viewer", false);
    expect(holders("hero", "turn", "viewer")).toEqual(["hero", "turn"]);

    registry.setCanvasSlotVisibility("viewer", true);
    expect(holders("hero", "turn", "viewer")).toEqual(["turn", "viewer"]);

    // Back on screen, "hero" waits: every holder is on screen.
    registry.setCanvasSlotVisibility("hero", true);
    expect(holders("hero", "turn", "viewer")).toEqual(["turn", "viewer"]);
  });

  it("hands the slot of a holder leaving the screen to a waiting stage on screen", () => {
    registry.requestCanvasSlot("hero", true);
    registry.requestCanvasSlot("turn", true);
    registry.requestCanvasSlot("viewer", true);
    expect(holders("hero", "turn", "viewer")).toEqual(["hero", "turn"]);

    registry.setCanvasSlotVisibility("hero", false);
    expect(holders("hero", "turn", "viewer")).toEqual(["turn", "viewer"]);
  });

  it("moves nothing when a holder leaves the screen and no stage on screen waits", () => {
    registry.requestCanvasSlot("hero", true);
    registry.requestCanvasSlot("turn", true);
    registry.requestCanvasSlot("viewer", false);

    registry.setCanvasSlotVisibility("hero", false);
    expect(holders("hero", "turn", "viewer")).toEqual(["hero", "turn"]);
  });

  it("ignores the visibility of a stage that neither holds nor waits", () => {
    registry.requestCanvasSlot("hero", false);
    registry.requestCanvasSlot("turn", false);
    registry.setCanvasSlotVisibility("viewer", true);
    expect(holders("hero", "turn", "viewer")).toEqual(["hero", "turn"]);
  });

  it("tells subscribers when the holders change, and only then", () => {
    const listener = vi.fn();
    const unsubscribe = registry.subscribeCanvasSlots(listener);

    registry.requestCanvasSlot("hero");
    expect(listener).toHaveBeenCalledTimes(1);
    registry.releaseCanvasSlot("nobody");
    expect(listener).toHaveBeenCalledTimes(1);
    registry.setCanvasSlotVisibility("hero", false);
    expect(listener).toHaveBeenCalledTimes(1);
    registry.releaseCanvasSlot("hero");
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    registry.requestCanvasSlot("turn");
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
