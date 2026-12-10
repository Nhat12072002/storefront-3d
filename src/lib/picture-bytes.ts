/**
 * Reads what an uploaded picture really is from its first bytes, without decoding it: the format
 * (WebP or JPEG), the pixel size and, for WebP, whether it carries an alpha channel. The upload of
 * rendered pictures trusts this, never the Content-Type the browser declared or a file name.
 *
 * Pure and isomorphic. References: the WebP container specification (RIFF, VP8 / VP8L / VP8X chunks)
 * and ITU T.81 (JPEG markers).
 */

export interface PictureFacts {
  contentType: "image/webp" | "image/jpeg";
  width: number;
  height: number;
  /** WebP: the file declares an alpha channel. JPEG never has one. */
  hasAlpha: boolean;
}

const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];
/** Offset of the first chunk's FourCC, and of its payload. */
const FIRST_CHUNK = 12;
const FIRST_PAYLOAD = 20;
/** VP8X flags: bit 4 says the image has alpha. */
const VP8X_ALPHA_FLAG = 0x10;
const VP8L_SIGNATURE = 0x2f;
const VP8_START_CODE = [0x9d, 0x01, 0x2a];
const FOURTEEN_BITS = 0x3fff;

const JPEG_START = [0xff, 0xd8];
const MARKER_PREFIX = 0xff;
const START_OF_SCAN = 0xda;
/** Markers without a length: TEM and RST0..7 (and a stray SOI). */
const STANDALONE_MARKERS = new Set([0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8]);
/** Start of frame, baseline to lossless, the markers that carry the frame's size (not DHT, JPG, DAC). */
const START_OF_FRAME = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

function fourCC(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + 4));
}

function uint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function uint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function uint24LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function uint32LE(bytes: Uint8Array, offset: number): number {
  return (uint24LE(bytes, offset) + bytes[offset + 3] * 0x1000000) >>> 0;
}

function readWebP(bytes: Uint8Array): PictureFacts | null {
  if (bytes.length < 30 || !startsWith(bytes, RIFF) || !startsWith(bytes, WEBP, 8)) return null;
  switch (fourCC(bytes, FIRST_CHUNK)) {
    case "VP8X": {
      const hasAlpha = (bytes[FIRST_PAYLOAD] & VP8X_ALPHA_FLAG) !== 0;
      return {
        contentType: "image/webp",
        width: uint24LE(bytes, FIRST_PAYLOAD + 4) + 1,
        height: uint24LE(bytes, FIRST_PAYLOAD + 7) + 1,
        hasAlpha,
      };
    }
    case "VP8L": {
      if (bytes[FIRST_PAYLOAD] !== VP8L_SIGNATURE) return null;
      const bits = uint32LE(bytes, FIRST_PAYLOAD + 1);
      return {
        contentType: "image/webp",
        width: (bits & FOURTEEN_BITS) + 1,
        height: ((bits >>> 14) & FOURTEEN_BITS) + 1,
        hasAlpha: ((bits >>> 28) & 1) === 1,
      };
    }
    case "VP8 ": {
      if (!startsWith(bytes, VP8_START_CODE, FIRST_PAYLOAD + 3)) return null;
      return {
        contentType: "image/webp",
        width: uint16LE(bytes, FIRST_PAYLOAD + 6) & FOURTEEN_BITS,
        height: uint16LE(bytes, FIRST_PAYLOAD + 8) & FOURTEEN_BITS,
        hasAlpha: false,
      };
    }
    default:
      return null;
  }
}

function readJpeg(bytes: Uint8Array): PictureFacts | null {
  if (!startsWith(bytes, JPEG_START)) return null;
  let offset = 2;
  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== MARKER_PREFIX) return null;
    const marker = bytes[offset + 1];
    if (marker === MARKER_PREFIX) {
      offset += 1; // fill byte
      continue;
    }
    if (STANDALONE_MARKERS.has(marker)) {
      offset += 2;
      continue;
    }
    if (marker === START_OF_SCAN) return null;
    if (START_OF_FRAME.has(marker)) {
      if (offset + 8 >= bytes.length) return null;
      return { contentType: "image/jpeg", height: uint16BE(bytes, offset + 5), width: uint16BE(bytes, offset + 7), hasAlpha: false };
    }
    offset += 2 + uint16BE(bytes, offset + 2);
  }
  return null;
}

/** The format, size and alpha of a WebP or JPEG file, or null for anything else (or a truncated header). */
export function inspectPicture(bytes: Uint8Array): PictureFacts | null {
  return readWebP(bytes) ?? readJpeg(bytes);
}
