import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { contentMetadata } from "@/components/content/content-metadata";
import { storeSocialImage } from "@/lib/social-image";

// Which files under /public exist, per test. The real check reads the disk.
const files = vi.hoisted(() => ({ present: new Set<string>() }));
vi.mock("@/lib/public-files", () => ({
  publicFileExists: (sitePath: string) => files.present.has(sitePath),
}));

const EDITORIAL_CARD = "/images/editorial/og-base.jpg";
const FLAGSHIP_CARD = "/images/og/sotto-one.jpg";

/** Width and height from a JPEG's start-of-frame segment. */
function jpegSize(bytes: Buffer): { width: number; height: number } {
  let offset = 2;
  while (offset < bytes.length) {
    const marker = bytes[offset + 1];
    if (marker !== undefined && marker >= 0xc0 && marker <= 0xc3) {
      return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
    }
    offset += 2 + bytes.readUInt16BE(offset + 2);
  }
  throw new Error("No start-of-frame segment");
}

/**
 * The picture a shared link shows. The editorial pictures are rendered on demand and a deploy can
 * lack them: the home page of 0.3.1 shared /images/editorial/og-base.jpg, which answered 404.
 */
describe("store social image", () => {
  beforeEach(() => {
    files.present.clear();
  });

  it("shares the editorial card once it is rendered", () => {
    files.present.add(EDITORIAL_CARD);
    expect(storeSocialImage()).toEqual({ url: EDITORIAL_CARD, width: 1200, height: 630, alt: "Sotto One headphones in Graphite" });
  });

  it("falls back to the flagship's product card, a file the repository keeps", () => {
    const image = storeSocialImage();
    expect(image).toEqual({ url: FLAGSHIP_CARD, width: 1200, height: 630, alt: "Sotto One headphones in Graphite" });
    const bytes = readFileSync(path.join(process.cwd(), "public", image.url));
    expect(jpegSize(bytes)).toEqual({ width: image.width, height: image.height });
  });

  it("is the default picture of a content page", () => {
    const shared = contentMetadata({ title: "FAQ", description: "Answers.", path: "/faq" });
    expect(shared.openGraph?.images).toEqual([storeSocialImage()]);
    expect(shared.openGraph).toMatchObject({ type: "website", siteName: "SOTTO", url: "/faq", title: "FAQ" });

    const own = { url: "/images/og/nordhavn-b2.jpg", width: 1200, height: 630, alt: "Nordhavn B2" };
    expect(contentMetadata({ title: "B2", description: "A speaker.", path: "/about", image: own }).openGraph?.images).toEqual([own]);
  });
});
