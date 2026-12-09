"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { NeutralToneMapping, PCFShadowMap, PerspectiveCamera, SRGBColorSpace, Vector3, type MeshPhysicalMaterial } from "three";

import type { SurfaceFinish } from "@/lib/three/model-descriptor";

import { buildSlab } from "../geometry/rounded-slab";
import { createFinishMaterial, disposeFinishMaterial } from "../materials/finishes";
import { resolveViewPreset } from "../stage/camera-fit";
import { StudioStage } from "../stage/studio-stage";

/**
 * Colour calibration board (development only): swatch tiles in every finish, each turned to face
 * the camera of the "hero" view under the studio rig. The page samples the centre of every tile
 * and compares it with the swatch, which is how the rig and tone mapping are tuned so rendered
 * products read as the colour a shopper picks.
 */

interface Tile {
  label: string;
  hex: string;
  finish: SurfaceFinish;
}

const SWATCHES: ReadonlyArray<readonly [string, string]> = [
  ["white", "#f2f1ed"],
  ["bone", "#e6dfd1"],
  ["stone", "#cfcdc6"],
  ["sand", "#c9b79c"],
  ["silver", "#b9bbbe"],
  ["clay", "#b5654a"],
  ["moss", "#5d6b4f"],
  ["blueprint", "#2456d6"],
  ["walnut", "#6b4a33"],
  ["graphite", "#2e2e30"],
  ["ink", "#1f2a44"],
  ["black", "#141414"],
];

const ROWS: readonly SurfaceFinish[] = ["matte", "satin", "gloss", "leather", "fabric", "brushed-metal", "polished-metal"];

const TILES: readonly Tile[] = ROWS.flatMap((finish) => SWATCHES.map(([label, hex]) => ({ label, hex, finish })));

const TILE = 0.026;
const GAP = 0.008;
const PITCH = TILE + GAP;
const CAMERA_DISTANCE = 1.6;

export interface CalibrationSample {
  label: string;
  finish: SurfaceFinish;
  swatch: string;
  measured: string;
}

declare global {
  interface Window {
    __CALIBRATION__?: CalibrationSample[];
  }
}

function tilePosition(index: number): [number, number] {
  const column = index % SWATCHES.length;
  const row = Math.floor(index / SWATCHES.length);
  return [(column - (SWATCHES.length - 1) / 2) * PITCH, ((ROWS.length - 1) / 2 - row) * PITCH + 0.13];
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
}

function sampleTiles(canvas: HTMLCanvasElement, points: ReadonlyArray<readonly [number, number]>): CalibrationSample[] {
  const copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  const context = copy.getContext("2d");
  if (!context) return [];
  context.drawImage(canvas, 0, 0);
  return TILES.map((tile, index) => {
    const [x, y] = points[index];
    const pixels = context.getImageData(Math.round(x) - 4, Math.round(y) - 4, 9, 9).data;
    const sum = [0, 0, 0];
    for (let offset = 0; offset < pixels.length; offset += 4) for (let channel = 0; channel < 3; channel += 1) sum[channel] += pixels[offset + channel];
    const count = pixels.length / 4;
    return { label: tile.label, finish: tile.finish, swatch: tile.hex, measured: toHex(sum[0] / count, sum[1] / count, sum[2] / count) };
  });
}

function CalibrationContent() {
  const rigYaw = useRef(0);
  const preset = resolveViewPreset("hero");
  const frames = useRef(0);
  const geometry = useMemo(() => buildSlab({ shape: { a: TILE / 2, b: TILE / 2, n: 4 }, thickness: 0.006, backRadius: 0.0015, frontRadius: 0.0015 }, 96), []);
  const materials = useMemo<MeshPhysicalMaterial[]>(() => TILES.map((tile) => createFinishMaterial(tile.finish, tile.hex, tile.label)), []);
  const direction = useMemo(() => {
    const azimuth = (preset.azimuth * Math.PI) / 180;
    const elevation = (preset.elevation * Math.PI) / 180;
    return new Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));
  }, [preset.azimuth, preset.elevation]);
  const right = useMemo(() => new Vector3().crossVectors(new Vector3(0, 1, 0), direction).normalize(), [direction]);
  const up = useMemo(() => new Vector3().crossVectors(direction, right).normalize(), [direction, right]);

  useEffect(() => () => {
    geometry.dispose();
    materials.forEach(disposeFinishMaterial);
  }, [geometry, materials]);

  // The camera is aimed from the frame state, where R3F hands it over to be changed; a camera read
  // with useThree belongs to render and must stay untouched.
  useFrame(({ camera, gl }) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    rigYaw.current = (preset.azimuth * Math.PI) / 180;
    camera.fov = preset.fov;
    camera.position.copy(direction).multiplyScalar(CAMERA_DISTANCE).add(new Vector3(0, 0.13, 0));
    camera.lookAt(0, 0.13, 0);
    camera.updateProjectionMatrix();
    frames.current += 1;
    if (frames.current !== 12) return;
    const points = TILES.map((_, index) => {
      const [x, y] = tilePosition(index);
      const world = new Vector3().addScaledVector(right, x).addScaledVector(up, y - 0.13).add(new Vector3(0, 0.13, 0));
      const projected = world.project(camera);
      return [((projected.x + 1) / 2) * gl.domElement.width, ((1 - projected.y) / 2) * gl.domElement.height] as const;
    });
    window.__CALIBRATION__ = sampleTiles(gl.domElement, points);
  });

  return (
    <StudioStage deterministic rigYaw={rigYaw} radius={0.25}>
      {TILES.map((tile, index) => {
        const [x, y] = tilePosition(index);
        const position = new Vector3().addScaledVector(right, x).addScaledVector(up, y - 0.13).add(new Vector3(0, 0.13, 0));
        const facing = position.clone().addScaledVector(direction, 1);
        return (
          <mesh
            key={`${tile.finish}-${tile.label}`}
            geometry={geometry}
            material={materials[index]}
            position={position}
            onUpdate={(mesh) => mesh.lookAt(facing)}
          />
        );
      })}
    </StudioStage>
  );
}

export function CalibrationScene() {
  return (
    <div style={{ width: 1600, height: 900, flex: "none" }}>
      <Canvas
        dpr={1}
        gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true, toneMapping: NeutralToneMapping, outputColorSpace: SRGBColorSpace }}
        shadows={{ enabled: true, type: PCFShadowMap }}
        camera={{ fov: 22, near: 0.05, far: 10, position: [0, 0.2, 1.6] }}
      >
        <CalibrationContent />
      </Canvas>
    </div>
  );
}
