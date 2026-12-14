"use client";

import { useFrame } from "@react-three/fiber";
import { Color, FrontSide, MeshPhysicalMaterial, MeshStandardMaterial } from "three";

import { getTexture } from "../../materials/texture-cache";
import { RECORD_GROOVES_NORMAL, RECORD_GROOVES_ORM, RECORD_LABEL_PRINT } from "../../materials/turntable-textures";

/**
 * Colour-independent materials of a turntable: the record's vinyl and the smoked acrylic lid.
 * Like the studio materials they never depend on the colourway, so one set serves every deck on
 * the page (a page-lifetime cache: GPU programs belong to a renderer and go with it).
 */
export interface TurntableMaterials {
  /** Glossy vinyl of the record's edge, bead and run-out. */
  vinyl: MeshPhysicalMaterial;
  /**
   * Grooved playing surface. The grooves run round the record, so the highlight stretches across
   * them, along the radius: anisotropy turned a quarter turn from the lathe's circumferential u.
   */
  grooves: MeshPhysicalMaterial;
  /** Smoked acrylic dust cover. */
  acrylic: MeshPhysicalMaterial;
}

const VINYL_COLOR = "#0b0b0c";
const GROOVE_ROUGHNESS = 0.4;
const GROOVE_ANISOTROPY = 0.85;
const GROOVE_NORMAL_SCALE = 0.4;
/** Smoked acrylic: dark grey-brown tint that lets about half the light through. */
const ACRYLIC_COLOR = "#1d1b1a";
const ACRYLIC_OPACITY = 0.42;

let shared: TurntableMaterials | null = null;

function createGrooves(): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({
    name: "record-grooves",
    color: VINYL_COLOR,
    roughness: GROOVE_ROUGHNESS,
    anisotropy: GROOVE_ANISOTROPY,
    anisotropyRotation: Math.PI / 2,
    specularIntensity: 1,
  });
  material.roughnessMap = getTexture(RECORD_GROOVES_ORM);
  material.normalMap = getTexture(RECORD_GROOVES_NORMAL);
  material.normalScale.set(GROOVE_NORMAL_SCALE, GROOVE_NORMAL_SCALE);
  return material;
}

function createAcrylic(): MeshPhysicalMaterial {
  // Alpha blending rather than transmission: the canvas is transparent, and transmission would
  // also make the lid vanish wherever only the empty background lies behind it.
  return new MeshPhysicalMaterial({
    name: "smoked-acrylic",
    color: ACRYLIC_COLOR,
    roughness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    specularIntensity: 1,
    transparent: true,
    opacity: ACRYLIC_OPACITY,
    depthWrite: false,
    side: FrontSide,
  });
}

export function getTurntableMaterials(): TurntableMaterials {
  if (shared) return shared;
  shared = {
    vinyl: new MeshPhysicalMaterial({ name: "vinyl", color: VINYL_COLOR, roughness: 0.18, clearcoat: 0.5, clearcoatRoughness: 0.1 }),
    grooves: createGrooves(),
    acrylic: createAcrylic(),
  };
  return shared;
}

const LABEL_ROUGHNESS = 0.82;
/** Linear luminance above which a label is light enough for dark ink. */
const LIGHT_LABEL_LUMINANCE = 0.12;
/** Dark ink: the label's own colour, much deeper (a duotone print). */
const DARK_INK_SHARE = 0.22;
/** Light ink on dark labels: mostly silver. */
const SILVER_INK = new Color(0.62, 0.62, 0.6);
const SILVER_INK_SHARE = 0.85;

export interface LabelMaterials {
  paper: MeshStandardMaterial;
  print: MeshStandardMaterial;
}

/**
 * Each deck's label materials, by the detail material whose colour they take. They live as long
 * as that material rather than the platter: a platter that mounts again keeps them, so their
 * shader programs are never released and linked again in a visible frame (a new material whose
 * old twin was already disposed finds no program to share). They go with the detail material,
 * when the model unmounts.
 */
const labels = new WeakMap<MeshPhysicalMaterial, LabelMaterials>();

function createLabelPrint(): MeshStandardMaterial {
  const print = new MeshStandardMaterial({
    name: "record-label-print",
    roughness: LABEL_ROUGHNESS - 0.2,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  });
  print.alphaMap = getTexture(RECORD_LABEL_PRINT);
  return print;
}

/** The label materials of the deck whose detail material is `detail`, made on first use. */
export function getLabelMaterials(detail: MeshPhysicalMaterial): LabelMaterials {
  const existing = labels.get(detail);
  if (existing) return existing;
  const created: LabelMaterials = {
    paper: new MeshStandardMaterial({ name: "record-label", roughness: LABEL_ROUGHNESS }),
    print: createLabelPrint(),
  };
  detail.addEventListener("dispose", () => {
    created.paper.dispose();
    created.print.dispose();
  });
  labels.set(detail, created);
  return created;
}

/** Matte paper label in the colour of the detail slot (it follows the colourway cross-fade). */
export function useLabelMaterial(detail: MeshPhysicalMaterial): MeshStandardMaterial {
  const material = getLabelMaterials(detail).paper;
  useFrame(() => {
    material.color.copy(detail.color);
  });
  return material;
}

/**
 * The label's print, drawn over the label through its ink mask: dark ink on a light label, silver
 * on a dark one, so it reads in every colourway. Pulled towards the camera so it never fights the
 * paper beneath it.
 */
export function useLabelPrintMaterial(detail: MeshPhysicalMaterial): MeshStandardMaterial {
  const material = getLabelMaterials(detail).print;
  useFrame(() => {
    const { r, g, b } = detail.color;
    const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722;
    if (luminance > LIGHT_LABEL_LUMINANCE) material.color.copy(detail.color).multiplyScalar(DARK_INK_SHARE);
    else material.color.copy(detail.color).lerp(SILVER_INK, SILVER_INK_SHARE);
  });
  return material;
}
