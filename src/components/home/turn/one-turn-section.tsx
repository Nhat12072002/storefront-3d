interface OneTurnSectionProps {
  /** Position of the section on the home page, for its numbered label. */
  index: number;
}

/**
 * One turn: the Okuri TT-1 turned once round by scrolling, pinned on a blueprint band, in five
 * chapters quoted from its spec sheet, with its buy panel in the frame (src/config/showcase.ts).
 * Renders nothing until the section is built, so the page around it keeps its final numbering.
 */
export async function OneTurnSection({ index }: OneTurnSectionProps) {
  void index;
  return null;
}
