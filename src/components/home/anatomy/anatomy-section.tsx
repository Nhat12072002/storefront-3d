import { CraftDetail } from "../craft/craft-detail";

interface AnatomySectionProps {
  /** Position of the section on the home page, for its numbered label. */
  index: number;
}

/**
 * Anatomy: the Calder Drift taken apart as the visitor scrolls, drawn as a numbered parts drawing
 * beside the studio's figures (src/config/showcase.ts). Until the drawing is built it shows the
 * Detail close-up it replaces, at its new place on the page.
 */
export function AnatomySection({ index }: AnatomySectionProps) {
  return <CraftDetail index={index} />;
}
