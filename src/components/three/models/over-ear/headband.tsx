"use client";

import { useMemo } from "react";
import { CatmullRomCurve3, Vector3, type BufferGeometry } from "three";

import { buildSlab } from "../../geometry/rounded-slab";
import { buildSweep, circleSection, superellipseSection } from "../../geometry/sweep";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { Stitches } from "../shared/stitches";
import { useDisposableRecord } from "../shared/use-disposable";
import { bandArc, layoutKey, type OverEarLayout } from "./layout";

/**
 * Headband in three constructions:
 * - single: one moulded band in the body colour over a padded underside;
 * - split: two metal rails with a pad bridging them at the crown;
 * - suspension: twin steel rods with a separate leather strap hanging below.
 * Every variant ends in a block above each cup that the slider or stem enters.
 */
const ARC_SAMPLES = 96;
const SWEEP_SEGMENTS = 180;
const Z_AXIS = new Vector3(0, 0, 1);
const DEG = Math.PI / 180;

interface ArcSpec {
  halfSpan: number;
  baseY: number;
  rise: number;
  exponent: number;
  /** Angular range in degrees, −90 (left end) to 90 (right end). */
  from?: number;
  to?: number;
  z?: number;
}

/** Superellipse arch in the X-Y plane: vertical at both ends, flatter at the crown. */
export function arcCurve({ halfSpan, baseY, rise, exponent, from = -90, to = 90, z = 0 }: ArcSpec): CatmullRomCurve3 {
  const points: Vector3[] = [];
  const power = 2 / exponent;
  for (let index = 0; index <= ARC_SAMPLES; index += 1) {
    const angle = (from + ((to - from) * index) / ARC_SAMPLES) * DEG;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    points.push(new Vector3(halfSpan * Math.sign(sin) * Math.abs(sin) ** power, baseY + rise * Math.abs(cos) ** power, z));
  }
  return new CatmullRomCurve3(points, false, "centripetal");
}

/** Pads thin out towards their ends. */
function padTaper(t: number): readonly [number, number] {
  const swell = Math.sin(Math.PI * t);
  return [0.3 + 0.7 * swell ** 0.35, 0.86 + 0.14 * swell ** 0.5];
}

interface BandPieces {
  structure: BufferGeometry[];
  pad: BufferGeometry;
  endBlock: BufferGeometry;
  slider: BufferGeometry;
}

function buildPieces(layout: OverEarLayout): BandPieces {
  const arc = bandArc(layout);
  const { params } = layout;
  const structure: BufferGeometry[] = [];
  if (params.band === "single") {
    const section = superellipseSection(layout.bandThickness, layout.bandWidth, 4.5, 32);
    structure.push(buildSweep({ path: arcCurve(arc), section, segments: SWEEP_SEGMENTS, binormal: Z_AXIS, caps: true }));
  } else {
    for (const z of [-layout.bandWidth / 2, layout.bandWidth / 2]) {
      const section = params.band === "split" ? superellipseSection(layout.bandThickness, 0.0048, 3.4, 20) : circleSection(layout.bandThickness / 2, 18);
      structure.push(buildSweep({ path: arcCurve({ ...arc, z }), section, segments: SWEEP_SEGMENTS, binormal: Z_AXIS, caps: true }));
    }
  }
  const pad = buildSweep({
    path: arcCurve(padArc(layout)),
    section: superellipseSection(layout.padThickness, layout.padWidth, params.band === "suspension" ? 6 : 2.6, 36),
    segments: SWEEP_SEGMENTS,
    binormal: Z_AXIS,
    caps: true,
    scaleAt: params.band === "suspension" ? undefined : padTaper,
  });
  const blockHalfZ = layout.bandWidth / 2 + (params.band === "single" ? 0.0018 : 0.0042);
  const endBlock = buildSlab({ shape: { a: blockHalfZ, b: 0.0085, n: 3.2 }, thickness: 0.0094, backRadius: 0.0026, frontRadius: 0.0026 }, 64);
  const sliderHalf = (layout.bandEndY - layout.yokeTopY) / 2 + 0.003;
  // Long axis along x with planar UVs, so the brushing runs down the slider once it is turned upright.
  const slider = buildSlab({ shape: { a: Math.max(sliderHalf, 0.002), b: 0.0042, n: 8 }, thickness: 0.0024, backRadius: 0.0007, frontRadius: 0.0007 }, 48, "planar");
  return { structure, pad, endBlock, slider };
}

/** Centre line of the pad (or the suspension strap) under the band. */
export function padArc(layout: OverEarLayout): ArcSpec {
  const arc = bandArc(layout);
  if (layout.params.band === "suspension") {
    return { ...arc, halfSpan: arc.halfSpan - 0.006, baseY: arc.baseY + 0.004, rise: arc.rise - 0.026, from: -74, to: 74 };
  }
  const inset = (layout.bandThickness + layout.padThickness) / 2 - 0.0012;
  const span = layout.params.band === "split" ? 50 : 62;
  return { ...arc, halfSpan: arc.halfSpan - inset, rise: arc.rise - inset, from: -span, to: span };
}

function stitchCurves(layout: OverEarLayout): CatmullRomCurve3[] {
  const pad = padArc(layout);
  const depth = layout.params.band === "suspension" ? layout.padThickness * 0.5 : layout.padThickness * 0.36;
  const z = layout.padWidth / 2 - 0.0028;
  return [-z, z].map((rowZ) => arcCurve({ ...pad, halfSpan: pad.halfSpan - depth, rise: pad.rise - depth, z: rowZ }));
}

type HeadbandGeometries = Record<string, BufferGeometry> & Omit<BandPieces, "structure">;

/** The band's pieces as one record (built ahead by geometry-plan.ts). */
export function buildHeadband(layout: OverEarLayout): HeadbandGeometries {
  const built = buildPieces(layout);
  return { ...Object.fromEntries(built.structure.map((geometry, index) => [`structure${index}`, geometry])), pad: built.pad, endBlock: built.endBlock, slider: built.slider };
}

export function headbandGeometryKey(layout: OverEarLayout): string {
  return `${layoutKey(layout)}:headband`;
}

export function Headband({ layout, materials }: { layout: OverEarLayout; materials: ColorwayMaterials }) {
  const key = layoutKey(layout);
  const pieces = useDisposableRecord(() => buildHeadband(layout), headbandGeometryKey(layout));
  // The curves are rebuilt only when the layout changes (`key` identifies it).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stitches = useMemo(() => stitchCurves(layout), [key]);
  const arc = bandArc(layout);
  const { band } = layout.params;
  const structureMaterial = band === "single" ? materials.body : materials.accent;
  const blockMaterial = band === "suspension" ? materials.accent : materials.body;
  const structureKeys = Object.keys(pieces).filter((name) => name.startsWith("structure"));

  return (
    <group name="headband">
      {structureKeys.map((name) => (
        <mesh key={name} name="band" geometry={pieces[name]} material={structureMaterial} castShadow receiveShadow />
      ))}
      <mesh name="headband-pad" geometry={pieces.pad} material={materials.soft} castShadow receiveShadow />
      {stitches.map((curve, index) => (
        <Stitches key={index} curve={curve} material={materials.detail} range={[0.1, 0.9]} />
      ))}
      {[-1, 1].map((sign) => (
        <group key={sign} name={sign < 0 ? "slider-left" : "slider-right"} position-x={sign * arc.halfSpan} rotation-y={Math.PI / 2}>
          <mesh geometry={pieces.endBlock} material={blockMaterial} position={[0, arc.baseY + 0.0035, -0.0047]} castShadow receiveShadow />
          {layout.params.yoke !== "stem" && (
            <mesh
              geometry={pieces.slider}
              material={materials.accent}
              position={[0, (arc.baseY + layout.yokeTopY) / 2, -0.0012]}
              rotation-z={Math.PI / 2}
              castShadow
              receiveShadow
            />
          )}
        </group>
      ))}
    </group>
  );
}
