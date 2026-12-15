/**
 * Which side of the product the live view faces, in words, for the screen-reader message the view
 * sends when a turn settles ("Turned to back right"). Free of three.js: the page module reads it.
 *
 * Angles follow the viewer's readout: azimuth 0 looks at the front, 90 at the product's right side,
 * elevation is the camera's height above the table. A view counts as the front, a side or the back
 * up to 30° either way, the way product photography calls a view from 24° "the front": the
 * catalogue's front stills stand 16° to 28° off the axis. The corners between take the other 30°.
 */

export type SideName =
  | "Front"
  | "Front right"
  | "Right side"
  | "Back right"
  | "Back"
  | "Back left"
  | "Left side"
  | "Front left"
  | "Top";

/** Half the span a face (front, a side, the back) covers either way of its axis, degrees. */
const FACE_HALF_SPAN = 30;
/** At this elevation and above the view looks down on the product more than at any side. */
export const TOP_ELEVATION = 50;

const FACES: readonly SideName[] = ["Front", "Right side", "Back", "Left side"];
const CORNERS: readonly SideName[] = ["Front right", "Back right", "Back left", "Front left"];

/** Degrees in 0..360, whatever the turn. */
export function wrapDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

export function sideName(azimuth: number, elevation: number): SideName {
  if (elevation >= TOP_ELEVATION) return "Top";
  const wrapped = wrapDegrees(azimuth);
  const face = Math.round(wrapped / 90) % 4;
  if (Math.abs(wrapped - Math.round(wrapped / 90) * 90) <= FACE_HALF_SPAN) return FACES[face];
  return CORNERS[Math.floor(wrapped / 90)];
}

/** The polite announcement once a key, an angle or Turn once comes to rest: "Turned to front right". */
export function turnedToMessage(azimuth: number, elevation: number): string {
  return `Turned to ${sideName(azimuth, elevation).toLowerCase()}`;
}
