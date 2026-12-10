import {
  Fraunces,
  Geist,
  Geist_Mono,
  Hanken_Grotesk,
  IBM_Plex_Mono,
  JetBrains_Mono,
  Newsreader,
  Reddit_Mono,
  Reddit_Sans,
  Space_Grotesk,
  Space_Mono,
} from "next/font/google";

import type { FontId } from "@/domain/appearance/fonts";

/**
 * Every typeface an appearance can use (src/domain/appearance/fonts.ts lists them for the editor).
 * next/font downloads them at build and serves them from the store's own origin. The default pair
 * (Reddit Sans and Reddit Mono) is preloaded; the alternates are not, so their files are fetched only
 * when a saved theme sets text in them. Each family is a CSS variable on <html>; the appearance
 * points `--font-display`, `--font-text` and `--font-code` at three of them.
 *
 * The alternates carry Latin Extended and Vietnamese as well (the option values must be literals:
 * next/font reads them at build). Variable fonts carry every weight in one file. IBM Plex Mono and Space Mono are not variable: only
 * the weights the type scale reaches are declared.
 */

const redditSans = Reddit_Sans({ variable: "--font-reddit-sans", subsets: ["latin"], display: "swap" });
const redditMono = Reddit_Mono({ variable: "--font-reddit-mono", subsets: ["latin"], display: "swap" });
const geist = Geist({ variable: "--font-geist", subsets: ["latin", "latin-ext", "vietnamese"], display: "swap", preload: false });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "latin-ext", "vietnamese"], display: "swap", preload: false });
const hankenGrotesk = Hanken_Grotesk({ variable: "--font-hanken-grotesk", subsets: ["latin", "latin-ext", "vietnamese"], display: "swap", preload: false });
const spaceGrotesk = Space_Grotesk({ variable: "--font-space-grotesk", subsets: ["latin", "latin-ext", "vietnamese"], display: "swap", preload: false });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin", "latin-ext", "vietnamese"], display: "swap", preload: false });
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin", "latin-ext", "vietnamese"], display: "swap", preload: false });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin", "latin-ext", "vietnamese"], display: "swap", preload: false });
const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  weight: ["300", "400", "500"],
  subsets: ["latin", "latin-ext", "vietnamese"],
  display: "swap",
  preload: false,
});
const spaceMono = Space_Mono({
  variable: "--font-space-mono",
  weight: ["400", "700"],
  subsets: ["latin", "latin-ext", "vietnamese"],
  display: "swap",
  preload: false,
});

const FONTS: Record<FontId, { variable: string }> = {
  "reddit-sans": redditSans,
  geist,
  "hanken-grotesk": hankenGrotesk,
  "space-grotesk": spaceGrotesk,
  fraunces,
  newsreader,
  "reddit-mono": redditMono,
  "geist-mono": geistMono,
  "jetbrains-mono": jetbrainsMono,
  "ibm-plex-mono": ibmPlexMono,
  "space-mono": spaceMono,
};

/** Class names that declare every family's variable: put them on <html>. */
export const FONT_VARIABLE_CLASSES: string = Object.values(FONTS)
  .map((font) => font.variable)
  .join(" ");
