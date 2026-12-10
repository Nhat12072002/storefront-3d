import { describe, expect, it } from "vitest";

import { inspectPicture } from "@/lib/picture-bytes";

import { jpeg, publicFile, RENDERED, webpExtended, webpLossless, webpLossy } from "../support/picture-files";

describe("inspectPicture", () => {
  it("reads the cut-outs and social cards the asset pipeline rendered", () => {
    expect(inspectPicture(publicFile(RENDERED.cutout))).toEqual({
      contentType: "image/webp",
      width: 1600,
      height: 1600,
      hasAlpha: true,
    });
    expect(inspectPicture(publicFile(RENDERED.social))).toEqual({
      contentType: "image/jpeg",
      width: 1200,
      height: 630,
      hasAlpha: false,
    });
  });

  it("reads the size and alpha flag of each kind of WebP", () => {
    expect(inspectPicture(webpExtended(1600, 1600, true))).toMatchObject({ width: 1600, height: 1600, hasAlpha: true });
    expect(inspectPicture(webpExtended(800, 600, false))).toMatchObject({ width: 800, height: 600, hasAlpha: false });
    expect(inspectPicture(webpLossless(1600, 900, true))).toMatchObject({ width: 1600, height: 900, hasAlpha: true });
    expect(inspectPicture(webpLossless(64, 64, false))).toMatchObject({ width: 64, height: 64, hasAlpha: false });
    expect(inspectPicture(webpLossy(1600, 1600))).toEqual({
      contentType: "image/webp",
      width: 1600,
      height: 1600,
      hasAlpha: false,
    });
  });

  it("reads a JPEG's size from its frame header, past the segments before it", () => {
    expect(inspectPicture(jpeg(1200, 630))).toEqual({ contentType: "image/jpeg", width: 1200, height: 630, hasAlpha: false });
  });

  it("knows nothing else, nor a header cut short", () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array<number>(40).fill(0)]);
    expect(inspectPicture(png)).toBeNull();
    expect(inspectPicture(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(inspectPicture(new Uint8Array())).toBeNull();
    expect(inspectPicture(webpExtended(1600, 1600, true).subarray(0, 24))).toBeNull();
    expect(inspectPicture(jpeg(1200, 630).subarray(0, 24))).toBeNull();
  });

  it("refuses a WebP whose first chunk is not an image, and a JPEG that starts its scan without a frame", () => {
    const unknownChunk = webpExtended(1600, 1600, true);
    unknownChunk.set(new TextEncoder().encode("EXIF"), 12);
    expect(inspectPicture(unknownChunk)).toBeNull();
    const scanFirst = Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0x00, 0x08, 0, 0, 0, 0, 0, 0]);
    expect(inspectPicture(scanFirst)).toBeNull();
  });
});
