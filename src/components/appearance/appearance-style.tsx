import { appearanceStylesheet, DEFAULT_APPEARANCE, sameAppearance, type Appearance } from "@/domain/appearance";

export interface AppearanceStyleProps {
  appearance: Appearance;
}

/**
 * The saved appearance as custom properties on the store's root, in <head> so the first paint
 * already has them. The default appearance prints nothing: globals.css ships its values. The text
 * comes only from validated tokens (hex colours, bounded numbers, font ids), never from free text.
 */
export function AppearanceStyle({ appearance }: AppearanceStyleProps) {
  if (sameAppearance(appearance, DEFAULT_APPEARANCE)) return null;
  return <style id="store-appearance" dangerouslySetInnerHTML={{ __html: appearanceStylesheet(appearance) }} />;
}
