import type { ViewPresetOverrides } from "../../stage/camera-fit";

/**
 * Camera adjustments for the photography of turntables (merged over DEFAULT_VIEW_PRESETS).
 * A deck is a low, wide box whose subject is its top: from the default 9° the record is a sliver
 * and the arm a line, so every view looks down on it more. The hero comes from the front left,
 * the way decks are catalogued: the platter in front, the arm in full length beyond it and the
 * belt deck's motor pod beside it. The angle view comes round to the arm's side and looks down
 * on the bearing and counterweight; the side view stays low enough to show the deck's profile.
 * The detail view looks steeply down on the headshell, so a closed dust cover is seen through
 * its flat top rather than its front edge, which would otherwise cut across the cartridge.
 */
export const TURNTABLE_VIEW_PRESETS: ViewPresetOverrides = {
  hero: { azimuth: -28, elevation: 21, fill: 0.86 },
  angle: { azimuth: 40, elevation: 34, fill: 0.84 },
  side: { azimuth: 90, elevation: 9, fill: 0.84 },
  detail: { azimuth: 24, elevation: 52, fill: 0.92 },
};
