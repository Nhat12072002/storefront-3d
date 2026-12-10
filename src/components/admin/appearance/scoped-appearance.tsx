import type { ComponentPropsWithoutRef, CSSProperties } from "react";

import { appearanceVariables, type Appearance, type GroundName } from "@/domain/appearance";
import { cn } from "@/lib/utils";

/** The ground utilities of globals.css, written out so Tailwind finds them. */
export const GROUND_CLASSES: Readonly<Record<GroundName, string>> = {
  stone: "ground-stone",
  surface: "ground-surface",
  ink: "ground-ink",
  blueprint: "ground-blueprint",
};

/** Every token of `appearance` as inline custom properties, plus the body's weight. */
export function scopedAppearanceStyle(appearance: Appearance): CSSProperties {
  return { ...appearanceVariables(appearance), fontWeight: "var(--weight-body)" } as CSSProperties;
}

export interface ScopedAppearanceProps extends ComponentPropsWithoutRef<"div"> {
  appearance: Appearance;
  ground?: GroundName;
}

/**
 * A piece of the store drawn with an appearance that is not the page's own: the admin keeps the
 * shipped design, and this box carries the edited tokens. A custom property is resolved where it is
 * declared, so the box declares every token itself and applies a ground utility, which maps the
 * role colours (fg, line, accent…) from the box's own palette. Components inside need nothing else.
 */
export function ScopedAppearance({ appearance, ground = "stone", className, style, children, ...props }: ScopedAppearanceProps) {
  return (
    <div
      {...props}
      data-appearance-scope=""
      style={{ ...scopedAppearanceStyle(appearance), ...style }}
      className={cn(GROUND_CLASSES[ground], "font-sans", className)}
    >
      {children}
    </div>
  );
}
