"use client";

import { Sparkles } from "lucide-react";

import { ICON_PROPS } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

import { setEffectsOff, useEffectsOff } from "./effects-preference";

export interface EffectsSwitchProps {
  /** On its own in a corner, for the shells without an announcement bar (checkout, admin). */
  floating?: boolean;
  className?: string;
}

/**
 * The visitor's switch for the season's effect. A toggle button: its name stays "Seasonal effects"
 * and aria-pressed carries the state. It shows only while an effect draws on the page
 * (`data-season-effect` on <html>), and its drawn switch follows `data-effects="off"`, which the
 * store's inline script sets before the first paint, so it never shows the wrong state. In the
 * bar on a phone a sparkle stands for the words, which leaves the ribbon its width.
 */
export function EffectsSwitch({ floating = false, className }: EffectsSwitchProps) {
  const isOff = useEffectsOff();
  return (
    <button
      type="button"
      aria-pressed={!isOff}
      onClick={() => setEffectsOff(!isOff)}
      className={cn(
        "hidden min-h-9 min-w-11 shrink-0 items-center justify-center gap-2.5 type-label text-fg-muted transition-colors duration-fast hover:text-fg season-effect:inline-flex",
        floating && "fixed bottom-3 left-3 z-raised min-h-11 rounded-xs border border-line-strong ground-ink px-3.5 shadow-[0_8px_32px_rgb(0_0_0/0.2)]",
        className,
      )}
    >
      <span className={floating ? undefined : "max-sm:sr-only"}>Seasonal effects</span>
      {floating ? null : <Sparkles {...ICON_PROPS} className="size-4 sm:hidden" />}
      <span aria-hidden="true" className="relative inline-block h-3.5 w-6.5 rounded-full border border-current">
        <span className="absolute top-1/2 left-0.5 size-2 -translate-y-1/2 translate-x-3 rounded-full bg-current transition-transform duration-base ease-out effects-off:translate-x-0" />
      </span>
    </button>
  );
}
