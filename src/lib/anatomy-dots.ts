import "server-only";

import { readFileSync } from "node:fs";
import path from "node:path";

import { anatomyDotsPath, parseAnatomyDots, type AnatomyDots } from "@/lib/showcase-stills";

const PUBLIC_DIR = path.join(process.cwd(), "public");

/**
 * The numbered dots rendered with a product's anatomy still (src/lib/showcase-stills.ts), read on
 * the server so the client gets plain numbers. Null when the file is missing or not a dots file:
 * the section then shows its still without dots, as when the still itself is missing.
 */
export function readAnatomyDots(productSlug: string, colorKey: string): AnatomyDots | null {
  let text: string;
  try {
    text = readFileSync(path.join(PUBLIC_DIR, anatomyDotsPath(productSlug, colorKey)), "utf8");
  } catch {
    return null;
  }
  try {
    return parseAnatomyDots(JSON.parse(text));
  } catch {
    return null;
  }
}
