/**
 * Picture headers built byte by byte, for tests of what the upload accepts: just enough of a WebP
 * or JPEG file for its format, size and alpha to be read (src/lib/picture-bytes.ts). The real
 * rendered pictures under public/images are the other half: the files the store already serves.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const ASCII = new TextEncoder();

function uint24LE(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff];
}

function uint32LE(value: number): number[] {
  return [...uint24LE(value), (value >>> 24) & 0xff];
}

/** Bytes on their own buffer, as a request body takes them. */
type Bytes = Uint8Array<ArrayBuffer>;

function riff(chunk: string, payload: number[]): Bytes {
  const body = [...ASCII.encode("WEBP"), ...ASCII.encode(chunk), ...uint32LE(payload.length), ...payload];
  return Uint8Array.from([...ASCII.encode("RIFF"), ...uint32LE(body.length), ...body]);
}

/** An extended WebP (VP8X), as browsers write a picture with an alpha channel. */
export function webpExtended(width: number, height: number, hasAlpha: boolean): Bytes {
  return riff("VP8X", [hasAlpha ? 0x10 : 0, 0, 0, 0, ...uint24LE(width - 1), ...uint24LE(height - 1)]);
}

/** A lossless WebP (VP8L). */
export function webpLossless(width: number, height: number, hasAlpha: boolean): Bytes {
  const bits = (width - 1) | ((height - 1) << 14) | ((hasAlpha ? 1 : 0) << 28);
  return riff("VP8L", [0x2f, ...uint32LE(bits >>> 0), 0, 0, 0, 0, 0]);
}

/** A simple lossy WebP (VP8): never an alpha channel. */
export function webpLossy(width: number, height: number): Bytes {
  return riff("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, width & 0xff, width >> 8, height & 0xff, height >> 8]);
}

/** A baseline JPEG: SOI, an APP0 segment, then the frame header. */
export function jpeg(width: number, height: number): Bytes {
  const app0 = [0xff, 0xe0, 0x00, 0x10, ...ASCII.encode("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const sof0 = [0xff, 0xc0, 0x00, 0x11, 8, height >> 8, height & 0xff, width >> 8, width & 0xff, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return Uint8Array.from([0xff, 0xd8, ...app0, ...sof0, 0xff, 0xd9]);
}

/** A file under public/, as bytes. */
export function publicFile(sitePath: string): Bytes {
  return new Uint8Array(readFileSync(path.resolve("public", `.${sitePath}`)));
}

/** A cut-out and a social card the asset pipeline rendered: real files of the kinds the upload takes. */
export const RENDERED = {
  cutout: "/images/products/calder-can/moss-hero.webp",
  otherCutout: "/images/products/calder-can/moss-angle.webp",
  social: "/images/og/calder-can.jpg",
} as const;
