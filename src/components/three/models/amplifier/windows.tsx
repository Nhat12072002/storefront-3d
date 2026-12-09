"use client";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { GroupMesh } from "../shared/group-mesh";
import { useDisposable } from "../shared/use-disposable";
import { getAmplifierMaterials } from "./amplifier-materials";
import type { FrontControls, WindowPlacement } from "./front-layout";
import { createDisplayTexture, createMeterTexture } from "./meter-texture";
import { useBacklitMaterial, useDisplayMaterial } from "./use-amplifier-materials";
import { buildDisplayPane, buildMeterGroups } from "./window-geometry";

/**
 * Backlit VU meters behind glass, and displays (a readout glowing through black glass). Both
 * light up in the colourway's detail colour.
 */
const CARD_GLOW = 0.75;
const READOUT_GLOW = 1.8;
/** Depth of a meter window; never deeper than the panel allows. */
const METER_DEPTH = 0.0065;
const PANEL_BACK_WALL = 0.0015;

interface WindowsProps {
  controls: FrontControls;
  panelThickness: number;
  layoutKey: string;
  materials: ColorwayMaterials;
  /** Readout of the displays: left and right aligned text. */
  readout: readonly [string, string];
}

function DisplayPane({ window, faceZ, readout, materials }: { window: WindowPlacement; faceZ: number; readout: readonly [string, string]; materials: ColorwayMaterials }) {
  const key = `${window.x}:${window.y}:${window.width}:${window.height}:${faceZ}`;
  const geometry = useDisposable(() => buildDisplayPane(window, faceZ), `pane:${key}`);
  const texture = useDisposable(() => createDisplayTexture(window.height / window.width, readout[0], readout[1]), `readout:${key}:${readout.join("|")}`);
  const material = useDisplayMaterial(materials.detail, texture, READOUT_GLOW);
  return <mesh name="display" geometry={geometry} material={material} receiveShadow />;
}

/** The meters share one card texture and one backlit material; built only when there are meters. */
function Meters({ meters, faceZ, depth, layoutKey, materials }: { meters: WindowPlacement[]; faceZ: number; depth: number; layoutKey: string; materials: ColorwayMaterials }) {
  const groups = useDisposable(() => buildMeterGroups(meters, faceZ, depth), `${layoutKey}:meters`);
  const aspect = meters[0].height / meters[0].width;
  const texture = useDisposable(() => createMeterTexture(aspect), `meter-card:${aspect}`);
  const card = useBacklitMaterial(materials.detail, texture, CARD_GLOW);
  const { glass, needle } = getAmplifierMaterials();
  const studio = getStudioMaterials();
  return (
    <group name="meters">
      <GroupMesh geometry={groups.get("wells")} material={studio.blackPlastic} />
      <GroupMesh geometry={groups.get("cards")} material={card} shadows={false} />
      <GroupMesh geometry={groups.get("needles")} material={needle} shadows={false} />
      <GroupMesh geometry={groups.get("glass")} material={glass} shadows={false} />
    </group>
  );
}

export function AmplifierWindows({ controls, panelThickness, layoutKey, materials, readout }: WindowsProps) {
  const meters = controls.windows.filter((window) => window.kind === "meter");
  const displays = controls.windows.filter((window) => window.kind === "display");
  const depth = Math.min(METER_DEPTH, panelThickness - PANEL_BACK_WALL);

  return (
    <group name="windows">
      {meters.length > 0 && <Meters meters={meters} faceZ={controls.faceZ} depth={depth} layoutKey={layoutKey} materials={materials} />}
      {displays.map((window) => (
        <DisplayPane key={`${window.x}:${window.y}`} window={window} faceZ={controls.faceZ} readout={readout} materials={materials} />
      ))}
    </group>
  );
}
