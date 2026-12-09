import type { ViewPresetOverrides } from "../../stage/camera-fit";

/**
 * Camera adjustments for the photography of loudspeakers (merged over DEFAULT_VIEW_PRESETS).
 * Bookshelf speakers and towers are sold in pairs standing side by side, so the detail view comes
 * round less far than the default: from the default 62° the nearer cabinet's side fills the frame
 * and the other cabinet crowds in behind it, where from 30° the tweeter and the trim ring of the
 * nearer cabinet face the camera.
 */
export const BOOKSHELF_SPEAKER_VIEW_PRESETS: ViewPresetOverrides = {
  detail: { azimuth: 30, elevation: 12 },
};
