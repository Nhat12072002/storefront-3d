"use client";

import type { ReactNode } from "react";

import type { GeometryGroups } from "../../geometry/parts";
import { getStudioMaterials } from "../../materials/studio-materials";
import { GroupMesh } from "../shared/group-mesh";
import type { CabinetPart } from "./cabinet-geometry";
import type { BookshelfLayout, SpeakerPlacement } from "./layout";
import type { RearPart } from "./rear-geometry";
import { getSpeakerMaterials } from "./speaker-materials";
import type { SpeakerSlots } from "./use-speaker-materials";

interface SpeakerProps {
  layout: BookshelfLayout;
  placement: SpeakerPlacement;
  cabinet: GeometryGroups<CabinetPart>;
  rear: GeometryGroups<RearPart>;
  slots: SpeakerSlots;
  /** Rendered in the cabinet's frame (the detail focus of the speaker nearest the camera). */
  children?: ReactNode;
}

/**
 * One cabinet of the family, stood on its feet or plinth and toed in towards the listener.
 * Named parts: speaker-left / speaker-right, each with cabinet, drivers, port, stand, badge,
 * grille and connections.
 */
export function Speaker({ layout, placement, cabinet, rear, slots, children }: SpeakerProps) {
  const speaker = getSpeakerMaterials();
  const studio = getStudioMaterials();
  return (
    <group name={`speaker-${placement.side}`} position={[placement.x, layout.centerY, 0]} rotation={[0, placement.rotationY, 0]}>
      <group name="cabinet">
        <GroupMesh geometry={cabinet.get("shell")} material={slots.cabinet} />
        <GroupMesh geometry={cabinet.get("baffle")} material={slots.baffle} />
      </group>
      <group name="drivers">
        <GroupMesh geometry={cabinet.get("trim")} material={slots.trim} />
        <GroupMesh geometry={cabinet.get("waveguide")} material={slots.waveguide} />
        <GroupMesh geometry={cabinet.get("screws")} material={studio.darkMetal} shadows={false} />
        <GroupMesh geometry={cabinet.get("surround")} material={speaker.surround} />
        <GroupMesh geometry={cabinet.get("cone")} material={speaker.paperCone} />
        <GroupMesh geometry={cabinet.get("cap")} material={speaker.dustCap} />
        <GroupMesh geometry={cabinet.get("dome")} material={speaker.silkDome} />
      </group>
      <group name="port">
        <GroupMesh geometry={cabinet.get("port")} material={speaker.portWall} />
        <GroupMesh geometry={cabinet.get("portFloor")} material={studio.cavity} shadows={false} />
      </group>
      <group name="stand">
        <GroupMesh geometry={cabinet.get("feet")} material={studio.rubber} />
        <GroupMesh geometry={cabinet.get("plinth")} material={slots.plinth} />
        <GroupMesh geometry={cabinet.get("spacer")} material={studio.blackPlastic} />
        <GroupMesh geometry={cabinet.get("spikes")} material={studio.steel} />
        <GroupMesh geometry={cabinet.get("discs")} material={studio.darkMetal} />
      </group>
      <group name="badge">
        <GroupMesh geometry={cabinet.get("badge")} material={slots.badge} shadows={false} />
        <GroupMesh geometry={cabinet.get("light")} material={slots.light} shadows={false} />
      </group>
      <GroupMesh geometry={cabinet.get("grille")} material={slots.grille} />
      <group name="connections">
        <GroupMesh geometry={rear.get("plate")} material={speaker.terminalPlate} />
        <GroupMesh geometry={rear.get("plastic")} material={studio.blackPlastic} />
        <GroupMesh geometry={rear.get("metal")} material={studio.steel} />
        <GroupMesh geometry={rear.get("holes")} material={studio.cavity} shadows={false} />
      </group>
      {children}
    </group>
  );
}
