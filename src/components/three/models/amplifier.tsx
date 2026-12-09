"use client";

import { useEffect, useMemo } from "react";
import { Vector3 } from "three";

import { useColorwayMaterials } from "../materials/use-colorway-materials";
import { useStage } from "../stage/stage-context";
import { AmplifierBody, AmplifierControls } from "./amplifier/controls";
import { amplifierLayoutKey, computeAmplifierLayout, type AmplifierStyle } from "./amplifier/layout";
import { TubeDeckParts } from "./amplifier/tube-deck";
import { AmplifierWindows } from "./amplifier/windows";
import { DetailFocus } from "./shared/detail-focus";
import { PART_NAMES, type FamilyModelProps } from "./types";

/**
 * Amplifiers at real-world scale, from the family params:
 * - integrated: machined aluminium front panel over a painted steel cover, input and volume
 *   knobs, backlit VU meters (or a display), headphone socket, power button, turned feet;
 * - tube: aluminium chassis with output and signal valves, transformer covers and a wire cage;
 * - dac: one machined case with a large knurled dial on top and headphone sockets in front.
 * `knobs` (1–3) and `meters` change the front layout of every style.
 *
 * Named parts: chassis, controls, windows (meters, display), deck (valves, transformers, cage).
 */
const READOUTS: Record<AmplifierStyle, readonly [string, string]> = {
  integrated: ["PHONO MM", "-32.5dB"],
  tube: ["LINE 1", "-20"],
  dac: ["USB", "-18.0"],
};

export function AmplifierModel({ params, colorway, dimensions }: FamilyModelProps<"amplifier">) {
  const layout = useMemo(() => computeAmplifierLayout(params, dimensions), [params, dimensions]);
  const key = amplifierLayoutKey(layout);
  const materials = useColorwayMaterials(colorway);
  const { requestShadowUpdate } = useStage();
  const focus = useMemo(() => {
    const { center, size } = layout.deck ? layout.deck.focus : layout.controls.focus;
    return { center: new Vector3(center[0], center[1], center[2]), size };
  }, [layout]);

  useEffect(() => requestShadowUpdate(), [layout, requestShadowUpdate]);

  return (
    <group name={PART_NAMES.root}>
      <AmplifierBody layout={layout} layoutKey={key} materials={materials} />
      <AmplifierWindows controls={layout.controls} panelThickness={layout.panel?.thickness ?? 0} layoutKey={key} materials={materials} readout={READOUTS[params.style]} />
      <AmplifierControls controls={layout.controls} layoutKey={key} materials={materials} />
      {layout.deck && <TubeDeckParts deck={layout.deck} layoutKey={key} materials={materials} />}
      <DetailFocus center={focus.center} size={focus.size} />
    </group>
  );
}
