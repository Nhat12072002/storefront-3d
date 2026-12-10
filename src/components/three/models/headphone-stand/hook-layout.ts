import type { ModelDimensions } from "../types";
import { buildStripPath, type StripPath } from "./strip-path";

/**
 * Halde Hook: an under-desk C-clamp of bent steel plate, tightened by a screw with a knurled thumb
 * wheel, and a hook arm that swivels on a pivot under the lower jaw. Catalog size: height × width
 * × depth (85 × 45 × 95 mm). Built in the X-Y profile plane like the other stands: the jaws point
 * to +X, the arm reaches back to −X and the width runs along Z. Photographed on its own, it rests
 * on the thumb wheel and the lined floor of the hook, the way it lies on a table.
 */
export const HOOK_DEFAULT_DIMENSIONS: ModelDimensions = [0.085, 0.045, 0.095];

export const HOOK = {
  plate: 0.006,
  /** Centre-line radius of the clamp's bends: a 3 mm inside radius, as 6 mm plate is bent. */
  plateBend: 0.006,
  plateEdge: 0.0018,
  /** A light break on the cut jaw tips, smaller than the edge radius (see strip-section.ts). */
  plateEnd: 0.001,
  plateCorner: 0.0045,
  /** From the spine's outer face to the jaw tips. */
  jawLength: 0.042,
  /** Underside of the lower jaw: below it the screw's travel and the thumb wheel. */
  lowerJaw: 0.031,
  jawPad: 0.0018,
  jawPadInset: 0.0035,
  screwX: 0.031,
  wheelRadius: 0.0125,
  wheelHeight: 0.009,
  pivotX: 0.013,
  washer: 0.002,
  armWidth: 0.022,
  armThickness: 0.005,
  armEdge: 0.0018,
  /** Centre line of the arm's drop, just behind the clamp's spine. */
  dropX: -0.004,
  tabBend: 0.0055,
  floorBend: 0.008,
  /** Top of the lip, where the cable notch starts; the prongs either side rise above it. */
  lipHeight: 0.021,
  prongLength: 0.0065,
  notchWidth: 0.0056,
  liner: 0.0012,
  minFloor: 0.012,
} as const;

export interface HookLayout {
  height: number;
  width: number;
  clamp: StripPath;
  /** Path distances of the top jaw's straight run (where the rubber pad sits). */
  topJaw: readonly [number, number];
  arm: StripPath;
  /** Path distances covered by the silicone liner: the drop's foot, the floor and the lip. */
  liner: readonly [number, number];
  /** Path distance where the lip splits into the two prongs of the cable notch. */
  prongsFrom: number;
  /** Top face of the lower jaw (the pressure pad sits on it with the screw backed off). */
  lowerJawTop: number;
}

export function computeHookLayout([height, width, depth]: ModelDimensions): HookLayout {
  const { plate, plateBend: bend, jawLength } = HOOK;
  const lowY = HOOK.lowerJaw + plate / 2;
  // Very short catalog heights still leave a usable throat.
  const topY = Math.max(height - plate / 2, lowY + 2 * bend + 0.012);
  const jawRun = jawLength - plate / 2 - bend;
  const clamp = buildStripPath({ x: jawLength, y: lowY, heading: Math.PI }, [
    { kind: "line", length: jawRun },
    { kind: "arc", radius: bend, sweep: Math.PI / 2 },
    { kind: "line", length: topY - lowY - 2 * bend },
    { kind: "arc", radius: bend, sweep: Math.PI / 2 },
    { kind: "line", length: jawRun },
  ]);

  const tabY = HOOK.lowerJaw - HOOK.washer - HOOK.armThickness / 2;
  const floorY = HOOK.liner + HOOK.armThickness / 2;
  const startX = HOOK.pivotX + HOOK.armWidth / 2;
  const tabRun = startX - (HOOK.dropX + HOOK.tabBend);
  const dropRun = tabY - HOOK.tabBend - (floorY + HOOK.floorBend);
  // The lip's outer face (with its liner) ends the catalog depth, measured from the wheel's rim.
  const front = Math.max(jawLength, HOOK.screwX + HOOK.wheelRadius);
  const lipX = Math.min(front - depth + HOOK.armThickness / 2 + HOOK.liner, HOOK.dropX - 2 * HOOK.floorBend - HOOK.minFloor);
  const floorRun = HOOK.dropX - lipX - 2 * HOOK.floorBend;
  const lipRun = HOOK.lipHeight - (floorY + HOOK.floorBend);
  const arm = buildStripPath({ x: startX, y: tabY, heading: Math.PI }, [
    { kind: "line", length: tabRun },
    { kind: "arc", radius: HOOK.tabBend, sweep: -Math.PI / 2 },
    { kind: "line", length: dropRun },
    { kind: "arc", radius: HOOK.floorBend, sweep: Math.PI / 2 },
    { kind: "line", length: floorRun },
    { kind: "arc", radius: HOOK.floorBend, sweep: Math.PI / 2 },
    { kind: "line", length: lipRun + HOOK.prongLength },
  ]);
  const floorBendFrom = tabRun + (HOOK.tabBend * Math.PI) / 2 + dropRun;
  const lipFrom = floorBendFrom + HOOK.floorBend * Math.PI + floorRun;
  return {
    height: topY + plate / 2,
    width,
    clamp,
    topJaw: [clamp.length - jawRun, clamp.length],
    arm,
    liner: [floorBendFrom - dropRun * 0.45, lipFrom + lipRun * 0.55],
    prongsFrom: arm.length - HOOK.prongLength,
    lowerJawTop: HOOK.lowerJaw + plate,
  };
}

export function hookLayoutKey(layout: HookLayout): string {
  return [layout.height, layout.width, layout.arm.length].map(String).join(":");
}
