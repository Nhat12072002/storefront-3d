"use client";

import { useMemo } from "react";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { DetailFocus } from "../shared/detail-focus";
import { Stitches } from "../shared/stitches";
import { useDisposableRecord } from "../shared/use-disposable";
import type { ModelDimensions } from "../types";
import { buildPostGeometries, computePostLayout, postDetailFocus, postLayoutKey, saddleStitchCurves } from "./post-geometry";

/**
 * Halde Post stand. Slots: body = the powder-coated post with its saddle cup and cable hook,
 * accent = the cast-iron base, soft = the leather saddle, detail = saddle stitching (falls back to
 * the accent, so the thread matches the base). The felt pad underneath is a studio material.
 * Named parts: post-base, post-felt, post-frame, post-saddle.
 */
interface PostStandProps {
  size: ModelDimensions;
  materials: ColorwayMaterials;
}

/** Stitch pitch on the saddle: a little finer than on headband leather, it is a small part. */
const STITCH_LENGTH = 0.0032;
const STITCH_GAP = 0.0018;

export function PostStand({ size, materials }: PostStandProps) {
  const layout = useMemo(() => computePostLayout(size), [size]);
  const geometries = useDisposableRecord(() => buildPostGeometries(layout), postLayoutKey(layout));
  const stitches = useMemo(() => saddleStitchCurves(layout), [layout]);
  const focus = useMemo(() => postDetailFocus(layout), [layout]);
  const studio = getStudioMaterials();

  return (
    <group name="post-stand">
      <mesh name="post-base" geometry={geometries.base} material={materials.accent} castShadow receiveShadow />
      <mesh name="post-felt" geometry={geometries.felt} material={studio.baffleCloth} receiveShadow />
      <mesh name="post-frame" geometry={geometries.frame} material={materials.body} castShadow receiveShadow />
      <mesh name="post-saddle" geometry={geometries.saddle} material={materials.soft} castShadow receiveShadow />
      {stitches.map((curve, index) => (
        <Stitches key={index} curve={curve} material={materials.detail} length={STITCH_LENGTH} gap={STITCH_GAP} />
      ))}
      <DetailFocus center={focus.center} size={focus.size} />
    </group>
  );
}
