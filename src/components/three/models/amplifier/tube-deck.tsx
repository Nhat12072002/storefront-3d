"use client";

import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { GroupMesh } from "../shared/group-mesh";
import { useDisposable } from "../shared/use-disposable";
import { getAmplifierMaterials } from "./amplifier-materials";
import { buildDeckGroups } from "./deck-geometry";
import type { TubeDeck } from "./tube-layout";
import { useGlowMaterial } from "./use-amplifier-materials";
import { buildValveGroups } from "./valve-geometry";

/** Heaters glow brighter than the pilot lamp: they are bare filaments, seen through clear glass. */
const HEATER_GLOW = 2.6;

/**
 * The valve amplifier's deck: valves in clear glass with their heaters glowing in the detail
 * colour, transformer covers and the wire cage in the accent finish. Glass casts no shadow (it
 * would read as a solid grey blot on the deck).
 */
export function TubeDeckParts({ deck, layoutKey, materials }: { deck: TubeDeck; layoutKey: string; materials: ColorwayMaterials }) {
  const valves = useDisposable(() => buildValveGroups(deck.valves, deck.deckY), `${layoutKey}:valves`);
  const parts = useDisposable(() => buildDeckGroups(deck), `${layoutKey}:deck`);
  const glow = useGlowMaterial(materials.detail, HEATER_GLOW);
  const amplifier = getAmplifierMaterials();
  return (
    <group name="deck">
      <GroupMesh geometry={parts.get("transformers")} material={materials.accent} />
      <GroupMesh geometry={parts.get("cage")} material={materials.accent} />
      <GroupMesh geometry={valves.get("socket")} material={amplifier.ceramic} />
      <GroupMesh geometry={valves.get("base")} material={amplifier.bakelite} />
      <GroupMesh geometry={valves.get("plates")} material={amplifier.plate} />
      <GroupMesh geometry={valves.get("mica")} material={amplifier.mica} />
      <GroupMesh geometry={valves.get("getter")} material={amplifier.getter} />
      <GroupMesh geometry={valves.get("glow")} material={glow} shadows={false} />
      <GroupMesh geometry={valves.get("glass")} material={amplifier.valveGlass} shadows={false} />
    </group>
  );
}
