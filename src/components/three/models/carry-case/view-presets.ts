import type { ViewPresetOverrides } from "../../stage/camera-fit";

/**
 * Camera adjustments for the photography of carry cases (merged over DEFAULT_VIEW_PRESETS).
 * The case lies flat, so every view looks down on it: from the default 9° the lid would be a
 * sliver above the zip band.
 */
export const CARRY_CASE_VIEW_PRESETS: ViewPresetOverrides = {
  hero: { azimuth: 22, elevation: 28, fill: 0.84 },
  angle: { azimuth: 52, elevation: 42, fill: 0.82 },
  side: { azimuth: 90, elevation: 12, fill: 0.8 },
  detail: { azimuth: 40, elevation: 20, fill: 0.92 },
};
