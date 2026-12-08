"use client";

import type { ThreeElements } from "@react-three/fiber";

import { buildLathe, type LathePoint } from "../../geometry/lathe";
import { getStudioMaterials } from "../../materials/studio-materials";
import { useDisposableRecord } from "./use-disposable";

/**
 * Dynamic driver (frame, surround, cone, coated dome, magnet) built around +Y with the diaphragm
 * on top. Used inside ear cups and earbud shells; only visible in exploded views.
 */
const SEGMENTS = 72;
const ARC_STEPS = 8;

function arc(centerRadius: number, centerHeight: number, radius: number, from: number, to: number): LathePoint[] {
  const points: LathePoint[] = [];
  for (let step = 0; step <= ARC_STEPS; step += 1) {
    const angle = from + ((to - from) * step) / ARC_STEPS;
    points.push([centerRadius + Math.cos(angle) * radius, centerHeight + Math.sin(angle) * radius]);
  }
  return points;
}

function driverProfiles(radius: number) {
  const depth = radius * 0.16;
  const frame: LathePoint[] = [
    [radius * 0.84, -depth * 0.2],
    [radius, -depth * 0.2],
    [radius, depth * 0.18],
    [radius * 0.9, depth * 0.18],
    [radius * 0.9, 0],
    [radius * 0.84, 0],
    [radius * 0.84, -depth * 0.2],
  ];
  const surround = arc(radius * 0.8, depth * 0.12, radius * 0.07, 0, Math.PI);
  const cone: LathePoint[] = [
    [radius * 0.34, -depth * 0.55],
    [radius * 0.74, depth * 0.1],
    [radius * 0.74, depth * 0.02],
    [radius * 0.34, -depth * 0.66],
  ];
  // Spherical cap seated in the cone's throat.
  const capRadius = radius * 0.34;
  const capHeight = radius * 0.06;
  const sphereRadius = (capRadius ** 2 + capHeight ** 2) / (2 * capHeight);
  const centerHeight = -depth * 0.55 + capHeight - sphereRadius;
  const dome = arc(0, centerHeight, sphereRadius, Math.acos(capRadius / sphereRadius), Math.PI / 2);
  const magnet: LathePoint[] = [
    [0, -depth * 2.6],
    [radius * 0.5, -depth * 2.6],
    [radius * 0.54, -depth * 2.45],
    [radius * 0.54, -depth * 0.9],
    [radius * 0.36, -depth * 0.9],
    [0, -depth * 0.9],
  ];
  return { frame, surround, cone, dome, magnet };
}

export function Driver({ radius, ...group }: { radius: number } & ThreeElements["group"]) {
  const geometries = useDisposableRecord(() => {
    const profiles = driverProfiles(radius);
    return {
      frame: buildLathe(profiles.frame, SEGMENTS),
      surround: buildLathe(profiles.surround, SEGMENTS),
      cone: buildLathe(profiles.cone, SEGMENTS),
      dome: buildLathe(profiles.dome, SEGMENTS),
      magnet: buildLathe(profiles.magnet, SEGMENTS),
    };
  }, `driver:${radius}`);
  const studio = getStudioMaterials();

  return (
    <group {...group}>
      <mesh geometry={geometries.frame} material={studio.blackPlastic} castShadow receiveShadow />
      <mesh geometry={geometries.surround} material={studio.rubber} castShadow receiveShadow />
      <mesh geometry={geometries.cone} material={studio.cone} castShadow receiveShadow />
      <mesh geometry={geometries.dome} material={studio.diaphragm} castShadow receiveShadow />
      <mesh geometry={geometries.magnet} material={studio.darkMetal} castShadow receiveShadow />
    </group>
  );
}
