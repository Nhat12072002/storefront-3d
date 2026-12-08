"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { memo, useLayoutEffect, useRef } from "react";
import type { DirectionalLight } from "three";

/**
 * Studio lighting rig, built only from local Lightformers rendered into an environment cube
 * (no presets, no HDR files, no network). It is a light tent tuned for colour fidelity: the
 * renderer uses Khronos PBR Neutral tone mapping, which reproduces a material's base colour when
 * the surface sees roughly unit radiance, so the rig surrounds the product with soft light of
 * about that level (a broad panel behind the camera, grey tent walls, a stone floor bounce) and
 * adds shape on top: a high key softbox on the left, a top panel and two rim strips behind.
 * Tiles in every swatch colour, facing the camera, render within a few percent of their swatch
 * (see /dev/three/calibration).
 *
 * The rig is described as seen from the camera (camera on +Z). `rigYaw` turns the whole rig with
 * the camera, so every view is lit like a product turned on a turntable under fixed lights.
 */

const ENVIRONMENT_RESOLUTION = 256;
/** Overall exposure of the rig (calibrated on /dev/three/calibration). */
const RIG_GAIN = 1.3;
/** Tent walls between the softboxes (linear radiance about 0.2). */
const TENT_WALLS = "#7d7d7d";
const FLOOR_BOUNCE = "#e9e4da";

export interface RigYawSource {
  /** Radians around +Y; read every frame. */
  current: number;
}

const Softboxes = memo(function Softboxes() {
  return (
    <>
      <color attach="background" args={[TENT_WALLS]} />
      {/* Front: broad, even panel behind the camera, a little to the left. */}
      <Lightformer form="rect" intensity={0.95} position={[-1.2, 1.2, 5]} scale={[9, 5, 1]} target={[0, 0, 0]} />
      {/* Key: softbox high on the left. */}
      <Lightformer form="rect" intensity={3} position={[-3.4, 3.6, 3]} scale={[4, 3, 1]} target={[0, 0, 0]} />
      {/* Top panel. */}
      <Lightformer form="rect" intensity={1.6} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[6, 4, 1]} />
      {/* Rim strips behind both sides draw a clean edge on cups, bands and cases. */}
      <Lightformer form="rect" intensity={5} position={[-3.6, 2.2, -3.4]} scale={[0.9, 5, 1]} target={[0, 0.4, 0]} />
      <Lightformer form="rect" intensity={4} position={[3.8, 2.6, -3]} scale={[0.9, 5, 1]} target={[0, 0.4, 0]} />
      {/* Floor bounce from a pale stone table. */}
      <Lightformer form="rect" intensity={0.7} color={FLOOR_BOUNCE} position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[12, 12, 1]} />
    </>
  );
});

export interface StudioLightingProps {
  rigYaw: RigYawSource;
  /** Scales the environment; 1 keeps lit dielectric surfaces close to their swatch. */
  intensity?: number;
  /** Casts the key light's shadows on the products themselves (self-shadowing). */
  keyShadows?: boolean;
  /** Radius of the scene in metres, used to size the key light's shadow camera. */
  sceneRadius: number;
  /** Resolution of the key light's shadow map (live stages on phones use less). */
  shadowMapSize?: number;
}

/** Direction of the key light in rig space (matches the key softbox). */
const KEY_DIRECTION: readonly [number, number, number] = [-0.62, 0.72, 0.5];
const KEY_INTENSITY = 0.9;
const SHADOW_MAP_SIZE = 2048;

export function StudioLighting({
  rigYaw,
  intensity = 1,
  keyShadows = true,
  sceneRadius,
  shadowMapSize = SHADOW_MAP_SIZE,
}: StudioLightingProps) {
  const scene = useThree((state) => state.scene);
  const keyLight = useRef<DirectionalLight>(null);
  const lastYaw = useRef<number | null>(null);

  useLayoutEffect(() => {
    const light = keyLight.current;
    if (!light) return;
    const camera = light.shadow.camera;
    const extent = sceneRadius * 1.4;
    camera.left = -extent;
    camera.right = extent;
    camera.top = extent;
    camera.bottom = -extent;
    camera.near = 0.01;
    camera.far = sceneRadius * 8;
    camera.updateProjectionMatrix();
    light.shadow.needsUpdate = true;
  }, [sceneRadius]);

  useFrame(() => {
    const yaw = rigYaw.current;
    if (lastYaw.current === yaw) return;
    lastYaw.current = yaw;
    scene.environmentRotation.set(0, yaw, 0);
    const light = keyLight.current;
    if (!light) return;
    const [x, y, z] = KEY_DIRECTION;
    const distance = sceneRadius * 4;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    light.position.set((x * cos + z * sin) * distance, y * distance, (-x * sin + z * cos) * distance);
    light.target.position.set(0, 0, 0);
    light.target.updateMatrixWorld();
    light.shadow.needsUpdate = true;
  });

  return (
    <>
      <Environment resolution={ENVIRONMENT_RESOLUTION} frames={1} environmentIntensity={intensity * RIG_GAIN}>
        <Softboxes />
      </Environment>
      <directionalLight
        ref={keyLight}
        intensity={KEY_INTENSITY * RIG_GAIN * intensity}
        castShadow={keyShadows}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.0015}
        shadow-radius={6}
        shadow-intensity={0.85}
      />
    </>
  );
}
