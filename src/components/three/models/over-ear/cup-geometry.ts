"use client";

import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile } from "../../geometry/lathe";
import { buildLoft } from "../../geometry/loft";
import { buildRing, buildSlab, ringRows } from "../../geometry/rounded-slab";
import { insetShape } from "../../geometry/superellipse";
import { useDisposableRecord } from "../shared/use-disposable";
import { layoutKey, type OverEarLayout } from "./layout";

/** Ring resolution of cup parts: enough for smooth silhouettes in a 1600 px close-up. */
const CUP_SEGMENTS = 128;
const CUSHION_INSET = 0.0012;
const CUSHION_EXPONENT = 2.7;
const TRIM_INSET = 0.0008;
const CAP_INSET = 0.0026;
const CAP_EMBED = 0.0015;
const GRILLE_RIM_WIDTH = 0.0046;
const BADGE_SHARE = 0.2;
const BADGE_THICKNESS = 0.0011;

export type CupGeometries = Record<
  "cushion" | "baffle" | "trim" | "housing" | "cap" | "badge" | "grilleRim" | "grille",
  BufferGeometry
>;

/** Local z positions of the stacked cup layers (cup axis, cushion face at 0). */
export function cupStack(layout: OverEarLayout) {
  const trim = layout.cushionThickness;
  const housing = trim + layout.trimThickness;
  const outer = housing + layout.housingThickness;
  return {
    baffle: layout.cushionThickness * 0.42,
    trim,
    housing,
    outer,
    cap: outer - CAP_EMBED,
    badge: outer - CAP_EMBED + layout.capThickness + CAP_EMBED + layout.capDome - BADGE_THICKNESS * 0.6,
    grille: outer + layout.capThickness * 0.3,
    driver: housing + layout.housingThickness * 0.35,
  };
}

function buildCushion(layout: OverEarLayout): BufferGeometry {
  const rows = ringRows({
    shape: insetShape(layout.cup, CUSHION_INSET),
    width: layout.cushionWidth,
    height: layout.cushionThickness,
    sectionExponent: CUSHION_EXPONENT,
    sectionSegments: 36,
  });
  return buildLoft(rows, { segments: CUP_SEGMENTS, closedProfile: true });
}

function buildBaffle(layout: OverEarLayout): BufferGeometry {
  const shape = insetShape(layout.cup, CUSHION_INSET + layout.cushionWidth - 0.004);
  return buildSlab({ shape, thickness: 0.0016, backRadius: 0.0006, frontRadius: 0.0006 }, CUP_SEGMENTS, "planar");
}

function buildHousing(layout: OverEarLayout): BufferGeometry {
  return buildSlab(
    { shape: layout.cup, thickness: layout.housingThickness, backRadius: 0.0025, frontRadius: 0.0055, bevelSegments: 10 },
    CUP_SEGMENTS,
    layout.params.back === "open" ? "planar" : "loft",
  );
}

function buildCap(layout: OverEarLayout): BufferGeometry {
  return buildSlab(
    {
      shape: insetShape(layout.cup, CAP_INSET),
      thickness: layout.capThickness + CAP_EMBED,
      backRadius: 0.001,
      frontRadius: 0.0042,
      frontDome: layout.capDome,
      bevelSegments: 10,
      capRings: 10,
    },
    CUP_SEGMENTS,
  );
}

export function useCupGeometries(layout: OverEarLayout): CupGeometries {
  return useDisposableRecord(() => {
    const isOpen = layout.params.back === "open";
    const rimShape = insetShape(layout.cup, CAP_INSET);
    return {
      cushion: buildCushion(layout),
      baffle: buildBaffle(layout),
      trim: buildSlab(
        { shape: insetShape(layout.cup, TRIM_INSET), thickness: layout.trimThickness, backRadius: 0.0007, frontRadius: 0.0007 },
        CUP_SEGMENTS,
      ),
      housing: buildHousing(layout),
      cap: buildCap(layout),
      badge: buildLathe(roundedDiscProfile(Math.min(layout.cup.a, layout.cup.b) * BADGE_SHARE, BADGE_THICKNESS, 0.0004), 64),
      grilleRim: isOpen
        ? buildRing({ shape: rimShape, width: GRILLE_RIM_WIDTH, height: layout.capThickness, sectionExponent: 3.2 }, CUP_SEGMENTS)
        : buildRing({ shape: rimShape, width: 0.001, height: 0.001, sectionExponent: 2 }, 8),
      grille: buildSlab(
        { shape: insetShape(rimShape, GRILLE_RIM_WIDTH * 0.7), thickness: 0.0012, backRadius: 0.0004, frontRadius: 0.0004 },
        CUP_SEGMENTS,
        "planar",
      ),
    };
  }, layoutKey(layout));
}
