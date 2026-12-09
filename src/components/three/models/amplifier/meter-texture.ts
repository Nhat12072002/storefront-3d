import { CanvasTexture, SRGBColorSpace } from "three";

/**
 * Printed faces behind the amplifiers' windows, drawn in code (no image files, no web fonts): a
 * VU meter card and a dot-matrix display. Each texture is both the face's colour and its emissive
 * map, so the backlight (the colourway's detail colour) glows through the card while the printed
 * scale stays dark, the way a backlit meter looks.
 */
export const METER_SCALE = {
  /** Needle pivot below the window centre, in window heights (it sits behind the panel). */
  pivotDrop: 0.66,
  /** Radius of the main scale arc, in window heights. */
  arcRadius: 1,
  /** Half the sweep of the scale, radians. */
  halfSweep: (46 * Math.PI) / 180,
} as const;

const TEXTURE_WIDTH = 640;
const TEXTURE_ANISOTROPY = 8;
const VU_MARKS: ReadonlyArray<readonly [db: number, label: string]> = [
  [-20, "20"],
  [-10, "10"],
  [-7, "7"],
  [-5, "5"],
  [-3, "3"],
  [-2, "2"],
  [-1, "1"],
  [0, "0"],
  [1, "1"],
  [2, "2"],
  [3, "3"],
];
const MINOR_MARKS = [-15, -8, -6, -4, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5];
/** The movement is linear in voltage and +3 VU is full scale. */
const FULL_SCALE_VOLTAGE = 10 ** (3 / 20);
const INK = "#16130f";
const OVERLOAD = "#b3261e";

/** Needle angle from vertical (positive to the right) for a share of full scale. */
export function needleAngle(share: number): number {
  return (share * 2 - 1) * METER_SCALE.halfSweep;
}

function shareOf(db: number): number {
  return 10 ** (db / 20) / FULL_SCALE_VOLTAGE;
}

interface Card {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
}

function createCard(aspect: number): { canvas: HTMLCanvasElement; card: Card | null } {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_WIDTH;
  canvas.height = Math.round(TEXTURE_WIDTH * aspect);
  const context = canvas.getContext("2d");
  return { canvas, card: context ? { context, width: canvas.width, height: canvas.height } : null };
}

function toTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = TEXTURE_ANISOTROPY;
  return texture;
}

/** Point on the card for a radius (window heights) and an angle from vertical, in pixels. */
function polar(card: Card, radius: number, angle: number): [number, number] {
  const unit = card.height;
  const pivotY = card.height / 2 + METER_SCALE.pivotDrop * unit;
  return [card.width / 2 + Math.sin(angle) * radius * unit, pivotY - Math.cos(angle) * radius * unit];
}

function arc(card: Card, radius: number, from: number, to: number, lineWidth: number, color: string) {
  const { context, height } = card;
  const [cx] = polar(card, 0, 0);
  const pivotY = card.height / 2 + METER_SCALE.pivotDrop * height;
  context.beginPath();
  context.arc(cx, pivotY, radius * height, from - Math.PI / 2, to - Math.PI / 2);
  context.lineWidth = lineWidth * height;
  context.strokeStyle = color;
  context.stroke();
}

function tick(card: Card, angle: number, inner: number, outer: number, lineWidth: number, color = INK) {
  const { context, height } = card;
  const [x0, y0] = polar(card, inner, angle);
  const [x1, y1] = polar(card, outer, angle);
  context.beginPath();
  context.moveTo(x0, y0);
  context.lineTo(x1, y1);
  context.lineWidth = lineWidth * height;
  context.strokeStyle = color;
  context.stroke();
}

function drawVuCard(card: Card) {
  const { context, width, height } = card;
  const [glowX, glowY] = polar(card, 0.35, 0);
  const backlight = context.createRadialGradient(glowX, glowY, height * 0.1, glowX, glowY, width * 0.62);
  backlight.addColorStop(0, "#fff7e2");
  backlight.addColorStop(1, "#e7d3a6");
  context.fillStyle = backlight;
  context.fillRect(0, 0, width, height);

  const { arcRadius, halfSweep } = METER_SCALE;
  const zero = needleAngle(shareOf(0));
  arc(card, arcRadius, -halfSweep, zero, 0.012, INK);
  arc(card, arcRadius + 0.024, zero, halfSweep, 0.05, OVERLOAD);
  for (const [db, label] of VU_MARKS) {
    const angle = needleAngle(shareOf(db));
    tick(card, angle, arcRadius - 0.006, arcRadius + 0.07, 0.011, db > 0 ? OVERLOAD : INK);
    const [x, y] = polar(card, arcRadius + 0.13, angle);
    context.font = `600 ${Math.round(height * 0.075)}px sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = db > 0 ? OVERLOAD : INK;
    context.fillText(label, x, y);
  }
  for (const db of MINOR_MARKS) tick(card, needleAngle(shareOf(db)), arcRadius, arcRadius + 0.04, 0.007, db > 0 ? OVERLOAD : INK);
  // Percent-modulation scale under the VU scale: 100 % is 0 VU.
  const inner = arcRadius - 0.15;
  arc(card, inner, -halfSweep, zero, 0.006, INK);
  for (let step = 0; step <= 10; step += 1) tick(card, needleAngle((shareOf(0) * step) / 10), inner - (step % 5 === 0 ? 0.05 : 0.03), inner, 0.006);

  context.fillStyle = INK;
  context.font = `700 ${Math.round(height * 0.2)}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const [vuX, vuY] = polar(card, 0.43, 0);
  context.fillText("VU", vuX, vuY);
  context.font = `600 ${Math.round(height * 0.09)}px sans-serif`;
  const [minusX, minusY] = polar(card, arcRadius + 0.12, -halfSweep - 0.09);
  const [plusX, plusY] = polar(card, arcRadius + 0.12, halfSweep + 0.09);
  context.fillText("−", minusX, minusY);
  context.fillStyle = OVERLOAD;
  context.fillText("+", plusX, plusY);
}

/** Backlit VU meter card for a window of height/width `aspect`. */
export function createMeterTexture(aspect: number): CanvasTexture {
  const { canvas, card } = createCard(aspect);
  if (card) drawVuCard(card);
  return toTexture(canvas);
}

const DOT_PITCH = 4;

/** Dot-matrix display: light characters on black (the emissive colour tints them). */
export function createDisplayTexture(aspect: number, left: string, right: string): CanvasTexture {
  const { canvas, card } = createCard(aspect);
  if (card) {
    const { context, width, height } = card;
    context.fillStyle = "#000000";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#ffffff";
    context.font = `700 ${Math.round(height * 0.56)}px monospace`;
    context.textBaseline = "middle";
    context.textAlign = "left";
    context.fillText(left, width * 0.06, height * 0.54);
    context.textAlign = "right";
    context.fillText(right, width * 0.94, height * 0.54);
    // Dark grid lines break the characters into dots.
    context.fillStyle = "#000000";
    for (let x = 0; x < width; x += DOT_PITCH) context.fillRect(x, 0, 1, height);
    for (let y = 0; y < height; y += DOT_PITCH) context.fillRect(0, y, width, 1);
  }
  return toTexture(canvas);
}
