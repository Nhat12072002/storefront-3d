"use client";

import { useFrame } from "@react-three/fiber";
import { MeshPhysicalMaterial } from "three";

import { hash2, valueNoise } from "../../materials/noise";
import { getTexture, heightToNormalData, sampleField, type TextureRecipe } from "../../materials/texture-cache";
import { useDisposable } from "../shared/use-disposable";

/**
 * Wool-blend speaker cloth, the kind woven for hi-fi: a plain weave of 1 mm yarns spun from fibres
 * of slightly different tones. Up close the weave shows in the normal map; from across the room
 * the melange does: every weft yarn drifts lighter and darker along its length, which draws the
 * faint horizontal heather that tells cloth from a painted panel. (The finish preset's fabric
 * texture is a 0.8 mm nylon weave that averages away at hero scale.)
 *
 * The wrap's UVs are metres with u along the bar, so the weft runs along it, as on the product.
 */
/** A 64 mm tile (16 texels per millimetre) repeats rarely enough along a 1.2 m bar not to show. */
const CLOTH_SIZE = 1024;
const CLOTH_TILE = 0.064;
const YARNS = 64;
/** Slubs (stretches where a yarn spins thicker and lighter) per tile along each weft. */
const SLUBS = 10;
const FIBRE_CELLS = 256;
const SEED = { weft: 101, slub: 103, phase: 105, warp: 107, fibre: 109 } as const;
/** The colour map multiplies the cloth colour; its mean is rescaled to this so the swatch holds. */
const COLOR_MEAN = 0.8;
const NORMAL_STRENGTH = 1.6;
const NORMAL_SCALE = 0.9;
/** Wool reads a touch rougher than the nylon of the fabric preset, with the same soft sheen. */
const CLOTH_FINISH = { roughness: 0.92, sheen: 1, sheenRoughness: 0.55, specularIntensity: 0.5 } as const;
const FULL = 255;

interface WeaveSample {
  height: number;
  weftOnTop: boolean;
  row: number;
  column: number;
}

/** Plain weave: warp and weft yarns passing over and under each other at every crossing. */
function weave(u: number, v: number): WeaveSample {
  const tu = u * YARNS;
  const tv = v * YARNS;
  const column = Math.floor(tu);
  const row = Math.floor(tv);
  const acrossWarp = Math.sqrt(Math.max(Math.sin(Math.PI * (tu - column)), 0));
  const acrossWeft = Math.sqrt(Math.max(Math.sin(Math.PI * (tv - row)), 0));
  const warp = (0.55 + 0.45 * Math.cos(Math.PI * (tv + column))) * acrossWarp;
  const weft = (0.55 + 0.45 * Math.cos(Math.PI * (tu + row + 1))) * acrossWeft;
  return { height: Math.max(warp, weft), weftOnTop: weft >= warp, row, column };
}

/** Smooth tone along one weft yarn; every yarn gets its own phase so slubs never line up. */
function slub(u: number, row: number): number {
  const x = u * SLUBS + hash2(row, 0, SEED.phase) * SLUBS;
  const cell = Math.floor(x);
  const t = x - cell;
  const a = hash2(cell % SLUBS, row, SEED.slub);
  const b = hash2((cell + 1) % SLUBS, row, SEED.slub);
  return a + (b - a) * t * t * (3 - 2 * t);
}

function clothTone(u: number, v: number): number {
  const sample = weave(u, v);
  const tone = sample.weftOnTop
    ? 0.4 * hash2(sample.row, 1, SEED.weft) + 0.6 * slub(u, sample.row)
    : 0.5 + 0.4 * (hash2(sample.column, 2, SEED.warp) - 0.5);
  const fibre = valueNoise(u * FIBRE_CELLS, v * FIBRE_CELLS, FIBRE_CELLS, SEED.fibre);
  // The gaps between yarns fall into shadow; the colour keeps that where the normals blur out.
  const shade = 0.78 + 0.22 * sample.height;
  return (0.72 + 0.34 * tone + 0.08 * (fibre - 0.5)) * shade;
}

const CLOTH_COLOR: TextureRecipe = {
  key: "soundbar-cloth-color",
  tileMetres: CLOTH_TILE,
  create: () => {
    const field = sampleField(CLOTH_SIZE, CLOTH_SIZE, clothTone);
    const mean = field.reduce((sum, value) => sum + value, 0) / field.length;
    const data = new Uint8Array(field.length * 4);
    field.forEach((value, index) => {
      const byte = Math.round(Math.min(Math.max((value * COLOR_MEAN) / mean, 0), 1) * FULL);
      data.set([byte, byte, byte, FULL], index * 4);
    });
    return { data, width: CLOTH_SIZE, height: CLOTH_SIZE };
  },
};

const CLOTH_NORMAL: TextureRecipe = {
  key: "soundbar-cloth-normal",
  tileMetres: CLOTH_TILE,
  create: () => {
    const field = sampleField(
      CLOTH_SIZE,
      CLOTH_SIZE,
      (u, v) => weave(u, v).height * 0.9 + valueNoise(u * FIBRE_CELLS, v * FIBRE_CELLS, FIBRE_CELLS, SEED.fibre) * 0.1,
    );
    return { data: heightToNormalData(field, CLOTH_SIZE, CLOTH_SIZE, NORMAL_STRENGTH), width: CLOTH_SIZE, height: CLOTH_SIZE };
  },
};

/**
 * The cloth in the colour of the soft slot. It copies the slot's colours every frame, so it follows
 * the colourway cross-fade of useColorwayMaterials without being rebuilt.
 */
export function useClothMaterial(soft: MeshPhysicalMaterial): MeshPhysicalMaterial {
  const material = useDisposable(() => {
    const cloth = new MeshPhysicalMaterial({ name: "soundbar-cloth", ...CLOTH_FINISH });
    cloth.map = getTexture(CLOTH_COLOR);
    cloth.normalMap = getTexture(CLOTH_NORMAL);
    cloth.normalScale.set(NORMAL_SCALE, NORMAL_SCALE);
    return cloth;
  }, "soundbar-cloth");
  useFrame(() => {
    material.color.copy(soft.color).multiplyScalar(1 / COLOR_MEAN);
    material.sheenColor.copy(soft.sheenColor);
  });
  return material;
}
