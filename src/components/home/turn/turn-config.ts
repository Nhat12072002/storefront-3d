import type { TurnStop } from "@/components/three/turn/dwell-curve";

/**
 * One turn of the Okuri TT-1 (src/config/showcase.ts): where the turn stops, what each stop says,
 * and the section's words. Free of three.js and of React, so the server section, the page's
 * scroll driver and the tests read the same table.
 *
 * The stops follow the deck's real layout (models/turntable/layout.ts): the platter on the left,
 * the arm pivot right of it, the motor pod in the left rear corner. θ is measured from the hero
 * heading (the hero still's azimuth), so θ 0 and θ 360 are the picture the rest of the store shows.
 */

/**
 * Angle, elevation and rest of each stop. The camera looks down at the platter, comes level with
 * the arm, drops to a low eye line along the back of the plinth, climbs to look down on the motor
 * pod, and settles back on the hero view. The first rest is short (the pin has only just engaged),
 * the last long (the buy panel's moment).
 */
export const TURN_STOPS: readonly TurnStop[] = [
  { theta: 0, elevation: 21, dwell: 0.06 },
  { theta: 90, elevation: 24, dwell: 0.08 },
  { theta: 180, elevation: 12, dwell: 0.08 },
  { theta: 270, elevation: 30, dwell: 0.08 },
  { theta: 360, elevation: 21, dwell: 0.12 },
];

export interface TurnChapterSpec {
  key: string;
  /** One word for the part, in the chapter's label and on the ruler. */
  label: string;
  /** The studio's line for the stop. */
  headline: string;
  /** Spec sheet rows quoted under the headline, in this order (a label the product lacks drops out). */
  specLabels: readonly string[];
  /** Which side of the deck faces the camera at the stop, for the stage's text alternative. */
  side: string;
}

/** One chapter per stop, in the order of TURN_STOPS. */
export const TURN_CHAPTERS: readonly TurnChapterSpec[] = [
  { key: "platter", label: "Platter", headline: "Weight where it turns.", specLabels: ["Platter", "Speeds"], side: "front" },
  {
    key: "arm",
    label: "Arm",
    headline: "Set up before it ships.",
    specLabels: ["Arm", "Cartridge", "Tracking force"],
    side: "right side",
  },
  {
    key: "plinth",
    label: "Plinth",
    headline: "Walnut or lacquer, all the way round.",
    specLabels: ["Plinth", "Feet"],
    side: "back",
  },
  {
    key: "drive",
    label: "Drive",
    headline: "The motor sits apart, on a pod of its own.",
    specLabels: ["Drive", "Wow and flutter"],
    side: "left side",
  },
  {
    key: "output",
    label: "Output",
    headline: "Phono stage built in, or switched off.",
    specLabels: ["Output", "Phono stage"],
    side: "front",
  },
];

const VIEW_COUNT_WORDS: Record<number, string> = { 2: "two", 3: "three", 4: "four" };

/** The words of the section (sentence case, no exclamation marks; docs/CONVENTIONS.md). */
export const TURN_COPY = {
  label: "One turn",
  title: "Every side of the TT-1.",
  intro: "Scroll to turn it once. It stops at each part worth a look, and every figure is from its spec sheet.",
  /** The resting layout's intro, by how many views it shows. */
  staticIntro: (viewCount: number) =>
    viewCount > 1
      ? `One turn in ${VIEW_COUNT_WORDS[viewCount] ?? viewCount} views. Every figure is from its spec sheet.`
      : "Every part worth a look, and every figure from its spec sheet.",
  skip: "Skip the turn",
  readout: "Turn",
  slider: "Turn",
  platterLegend: "Platter speed",
  finishLegend: "Finish",
  productLink: (name: string) => `See the ${name}`,
  /** Said beside the stage when the pictures cannot follow the chosen finish. */
  shownIn: (colorName: string) => `Shown in ${colorName}`,
} as const;

/** The section's place on the page, for its id and the skip link. */
export const TURN_SECTION_ID = "one-turn";
export const TURN_HEADING_ID = "home-turn-title";
