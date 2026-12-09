/**
 * Lens arithmetic shared by the live views. A live canvas often shows more than the still it
 * replaces: the product page sets its stills inside a padding, and the home hero lets its canvas
 * reach past the picture. Widening the lens by that ratio, from the same camera position, keeps
 * the still's frame exactly in the middle of the canvas, so the first live frame lands on the
 * picture the page already shows. Free of three.js, like everything a page may load early.
 */

const DEG = Math.PI / 180;

/** Vertical field of view (degrees) of a lens that takes in `factor` times the frame of a `fov` lens. */
export function widenFov(fov: number, factor: number): number {
  return (2 * Math.atan(Math.tan((fov * DEG) / 2) * factor)) / DEG;
}
