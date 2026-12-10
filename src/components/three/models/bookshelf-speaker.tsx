"use client";

import { useEffect, useMemo } from "react";
import { Vector3 } from "three";

import { useColorwayMaterials } from "../materials/use-colorway-materials";
import { useStage } from "../stage/stage-context";
import { buildCabinetGroups } from "./bookshelf-speaker/cabinet-geometry";
import { bookshelfLayoutKey, computeBookshelfLayout, type BookshelfLayout } from "./bookshelf-speaker/layout";
import { buildRearGroups } from "./bookshelf-speaker/rear-geometry";
import { Speaker } from "./bookshelf-speaker/speaker";
import { useSpeakerSlots } from "./bookshelf-speaker/use-speaker-materials";
import { DetailFocus } from "./shared/detail-focus";
import { useDisposable } from "./shared/use-disposable";
import { PART_NAMES, type FamilyModelProps } from "./types";

/**
 * Loudspeakers at real-world scale, from the family params:
 * - bookshelf (Nordhavn B2): a veneered or lacquered box with a contrasting baffle, a silk-dome
 *   tweeter in a shallow waveguide over a paper-cone woofer with metal trim rings, a rear port;
 *   sold as a pair whose left speaker holds the amplifier;
 * - monitor (Nordhavn M1): a matt box whose baffle and waveguide share one finish, a front slot
 *   port and a status light; every monitor is active;
 * - tower (Nordhavn T5): veneer or lacquer all round, tweeter, midrange and woofer with metal
 *   faceplates, a rear port and an aluminium plinth on spikes.
 * `drivers` (2 or 3) stacks the drivers under the tweeter, `grille` adds a cloth grille and `pair`
 * stands a second cabinet beside the first, both toed in a little towards the listener.
 *
 * Colourway: body = cabinet, accent = baffle or faceplates, waveguide and plinth, soft = grille,
 * detail = trim rings and badge (anodised) or the status light.
 */
const FOCUS_SPAN = 4.2;

/** The tweeter and the top of the driver under it, on the cabinet nearest the detail camera. */
function detailFocus(layout: BookshelfLayout): { center: Vector3; size: number } {
  const [tweeter] = layout.drivers;
  return { center: new Vector3(0, tweeter.y - tweeter.radius * 0.6, layout.front - 0.01), size: tweeter.radius * FOCUS_SPAN };
}

export function BookshelfSpeakerModel({ params, colorway, dimensions }: FamilyModelProps<"bookshelf-speaker">) {
  const layout = useMemo(() => computeBookshelfLayout(params, dimensions), [params, dimensions]);
  const key = bookshelfLayoutKey(layout);
  const cabinet = useDisposable(() => buildCabinetGroups(layout), key);
  const activeRear = useDisposable(() => buildRearGroups(layout, true), `${key}:active`);
  const passiveRear = useDisposable(() => buildRearGroups(layout, false), `${key}:passive`);
  const materials = useColorwayMaterials(colorway);
  const slots = useSpeakerSlots(materials, layout.spec);
  const { requestShadowUpdate } = useStage();
  const focus = useMemo(() => detailFocus(layout), [layout]);
  const nearest = layout.speakers[layout.speakers.length - 1];

  useEffect(() => requestShadowUpdate(), [layout, requestShadowUpdate]);

  return (
    <group name={PART_NAMES.root}>
      {layout.speakers.map((placement) => (
        <Speaker
          key={placement.side}
          layout={layout}
          placement={placement}
          cabinet={cabinet}
          rear={placement.isActive ? activeRear : passiveRear}
          slots={slots}
        >
          {placement === nearest && <DetailFocus center={focus.center} size={focus.size} />}
        </Speaker>
      ))}
    </group>
  );
}
