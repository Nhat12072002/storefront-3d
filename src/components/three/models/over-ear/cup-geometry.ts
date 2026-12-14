"use client";

import { useMemo } from "react";
import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile } from "../../geometry/lathe";
import { buildLoft } from "../../geometry/loft";
import { buildRing, buildSlab, ringRows } from "../../geometry/rounded-slab";
import { insetShape } from "../../geometry/superellipse";
import { useDisposable } from "../shared/use-disposable";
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

export type CupGeometries = Record<CupPiece, BufferGeometry>;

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

/** The pieces of a cup, each built (and prebuilt, geometry-plan.ts) on its own. */
export const CUP_PIECES = ["cushion", "baffle", "trim", "housing", "cap", "badge", "grilleRim", "grille"] as const;
export type CupPiece = (typeof CUP_PIECES)[number];

/** Key of one cup piece, shared by both cups (they are mirror images of one build). */
export function cupPieceKey(layout: OverEarLayout, piece: CupPiece): string {
  return `${layoutKey(layout)}:cup-${piece}`;
}

/** Builds one cup piece; open backs take a real grille rim, closed backs a token one. */
export function buildCupPiece(layout: OverEarLayout, piece: CupPiece): BufferGeometry {
  const rimShape = insetShape(layout.cup, CAP_INSET);
  switch (piece) {
    case "cushion":
      return buildCushion(layout);
    case "baffle":
      return buildBaffle(layout);
    case "trim":
      return buildSlab(
        { shape: insetShape(layout.cup, TRIM_INSET), thickness: layout.trimThickness, backRadius: 0.0007, frontRadius: 0.0007 },
        CUP_SEGMENTS,
      );
    case "housing":
      return buildHousing(layout);
    case "cap":
      return buildCap(layout);
    case "badge":
      return buildLathe(roundedDiscProfile(Math.min(layout.cup.a, layout.cup.b) * BADGE_SHARE, BADGE_THICKNESS, 0.0004), 64);
    case "grilleRim":
      return layout.params.back === "open"
        ? buildRing({ shape: rimShape, width: GRILLE_RIM_WIDTH, height: layout.capThickness, sectionExponent: 3.2 }, CUP_SEGMENTS)
        : buildRing({ shape: rimShape, width: 0.001, height: 0.001, sectionExponent: 2 }, 8);
    case "grille":
      return buildSlab(
        { shape: insetShape(rimShape, GRILLE_RIM_WIDTH * 0.7), thickness: 0.0012, backRadius: 0.0004, frontRadius: 0.0004 },
        CUP_SEGMENTS,
        "planar",
      );
  }
}

/**
 * The cup pieces, one resource each, so each can be prebuilt in its own task (no single build
 * comes near a long task) and taken here by its key.
 */
export function useCupGeometries(layout: OverEarLayout): CupGeometries {
  const cushion = useDisposable(() => buildCupPiece(layout, "cushion"), cupPieceKey(layout, "cushion"));
  const baffle = useDisposable(() => buildCupPiece(layout, "baffle"), cupPieceKey(layout, "baffle"));
  const trim = useDisposable(() => buildCupPiece(layout, "trim"), cupPieceKey(layout, "trim"));
  const housing = useDisposable(() => buildCupPiece(layout, "housing"), cupPieceKey(layout, "housing"));
  const cap = useDisposable(() => buildCupPiece(layout, "cap"), cupPieceKey(layout, "cap"));
  const badge = useDisposable(() => buildCupPiece(layout, "badge"), cupPieceKey(layout, "badge"));
  const grilleRim = useDisposable(() => buildCupPiece(layout, "grilleRim"), cupPieceKey(layout, "grilleRim"));
  const grille = useDisposable(() => buildCupPiece(layout, "grille"), cupPieceKey(layout, "grille"));
  return useMemo(
    () => ({ cushion, baffle, trim, housing, cap, badge, grilleRim, grille }),
    [cushion, baffle, trim, housing, cap, badge, grilleRim, grille],
  );
}
