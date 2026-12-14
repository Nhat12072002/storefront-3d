"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Group, Object3D } from "three";

import type { ModelDescriptor } from "@/lib/three/model-descriptor";

import { useFrameCap } from "../canvas/frame-cap";
import type { StageQuality } from "../canvas/use-stage-quality";
import { FAMILY_VIEW_PRESETS, ProductModel } from "../models";
import { resolveViewPreset } from "../stage/camera-fit";
import { StudioStage } from "../stage/studio-stage";
import { useModelRadius } from "../stage/use-model-bounds";
import { createPlatterSpin, stepPlatterSpin, type PlatterSpeed } from "./platter-spin";
import { TURN_MAX_FRAME_DELTA, type TurnChannel } from "./turn-channel";
import { useTurnRig } from "./turn-rig";

/**
 * The live One turn: the product on the studio stage, framed for the hero still at θ 0 and swept
 * round as the page scrolls (useTurnRig), with the turntable's platter spinning at the speed the
 * visitor chose. Frames are drawn only while the camera moves or the platter turns; settled and
 * stopped, the canvas draws nothing.
 */

/** Stage size for the first frame, before the model has been measured (as the still renderer). */
const INITIAL_RADIUS = 0.15;
/** Name of the turntable group that turns about the spindle (models/turntable/platter.tsx). */
const PLATTER_NAME = "platter";
/** A spinning record reads as smooth at this rate; nothing else moves, so no more is drawn. */
const PLATTER_FPS = 30;
const FULL_TURN = Math.PI * 2;

interface PlatterMotorProps {
  root: RefObject<Group | null>;
  speed: PlatterSpeed;
}

/**
 * Turns the platter group in the frame loop. Its frames come from the canvas's frame cap while it
 * turns, so a spinning record never puts the canvas on a full-rate loop.
 */
function PlatterMotor({ root, speed }: PlatterMotorProps) {
  const invalidate = useThree((state) => state.invalidate);
  const spin = useRef(createPlatterSpin());
  const platter = useRef<Object3D | null>(null);
  // The spin itself lives in a ref; React hears only when the platter starts or comes to rest.
  const [isSpinning, setIsSpinning] = useState(false);

  useFrameCap(speed !== "stop" || isSpinning, PLATTER_FPS);

  // A new setting draws its first frame at once; the frame cap keeps it going.
  useEffect(() => invalidate(), [speed, invalidate]);

  useFrame((_, rawDelta) => {
    const state = spin.current;
    if (speed === "stop" && state.omega === 0) return;
    platter.current ??= root.current?.getObjectByName(PLATTER_NAME) ?? null;
    const group = platter.current;
    const angle = stepPlatterSpin(state, speed, Math.min(rawDelta, TURN_MAX_FRAME_DELTA));
    if (group) group.rotation.y = (group.rotation.y + angle) % FULL_TURN;
    const hasSpin = state.omega !== 0;
    if (hasSpin !== isSpinning) setIsSpinning(hasSpin);
  });

  return null;
}

export interface TurnSceneProps {
  descriptor: ModelDescriptor;
  colorKey: string;
  dimensions: string | null;
  quality: StageQuality;
  channelRef: RefObject<TurnChannel>;
  platterSpeed: PlatterSpeed;
  /** The first pose has been drawn and settled: the canvas may be shown. */
  onReady: () => void;
}

export function TurnScene({ descriptor, colorKey, dimensions, quality, channelRef, platterSpeed, onReady }: TurnSceneProps) {
  const root = useRef<Group>(null);
  const rigYawRef = useRef(0);
  const radius = useModelRadius(root, "turn");
  const family = descriptor.kind === "procedural" ? descriptor.family : null;
  const preset = useMemo(() => resolveViewPreset("hero", family ? FAMILY_VIEW_PRESETS[family] : undefined), [family]);

  useTurnRig({ root, preset, radius, channelRef, rigYawRef, onReady });

  return (
    <StudioStage
      rigYaw={rigYawRef}
      radius={radius ?? INITIAL_RADIUS}
      shadowResolution={quality.shadowResolution}
      keyShadowMapSize={quality.keyShadowMapSize}
    >
      <group ref={root}>
        <ProductModel descriptor={descriptor} colorKey={colorKey} dimensions={dimensions} />
      </group>
      <PlatterMotor root={root} speed={platterSpeed} />
    </StudioStage>
  );
}
