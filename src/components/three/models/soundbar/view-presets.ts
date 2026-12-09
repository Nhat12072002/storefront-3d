import type { ViewPresetOverrides } from "../../stage/camera-fit";

/**
 * Camera adjustments for the photography of soundbars (merged over DEFAULT_VIEW_PRESETS).
 * A metre-long bar only 65 mm tall fills a square frame edge to edge as a thin band, so the views
 * look down on it a little more than the defaults, which shows the top deck and gives the band
 * some height. A true side view would look straight down the bar's length (an end cap with the
 * bar collapsing behind it), so "side" looks along the bar from just in front of its end instead.
 */
export const SOUNDBAR_VIEW_PRESETS: ViewPresetOverrides = {
  hero: { azimuth: 20, elevation: 12, fill: 0.92 },
  angle: { azimuth: 38, elevation: 26, fill: 0.9 },
  side: { azimuth: 72, elevation: 7, fill: 0.86, fov: 16 },
  detail: { azimuth: 56, elevation: 15, fill: 0.92 },
};
