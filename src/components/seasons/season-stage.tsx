"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useSyncExternalStore } from "react";

import { prefersReducedMotion } from "@/components/motion/tokens";
import { seasonAccentCss } from "@/domain/seasons/accent";
import type { StoreSeason } from "@/domain/seasons/store-season";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

import { useEffectsOff } from "./effects-preference";
import { EffectsSwitch } from "./effects-switch";
import { applySeasonMarks, seasonMarks, type SeasonScope } from "./season-attributes";
import { SeasonCanvas } from "./season-canvas";
import { useSeasonPreview } from "./season-preview";
import { SeasonPreviewBar } from "./season-preview-bar";

export interface SeasonStageProps {
  /** The saved season the server found for today, or null. */
  live: StoreSeason | null;
  /** "store" marks the season for the bar and the accent; "focused" (checkout, admin) draws the effect only. */
  scope: SeasonScope;
  /** Show an administrator's preview from this tab (the store and checkout; never the admin itself). */
  previews: boolean;
}

// Whether the page runs in the browser: false on the server and while hydrating, true from the
// render right after. Nothing changes later, so there is nothing to subscribe to.
const subscribeToNothing = () => () => undefined;
const isBrowser = () => true;
const isServer = () => false;

/**
 * The season on the page, on the client: it keeps <html>'s season attributes right on every
 * navigation (season-attributes.ts), draws the effect unless the visitor switched it off, and
 * shows an administrator's preview with its bar. Each route group's layout renders one, under
 * <Suspense> (usePathname); when Next hides a layout in <Activity> the effect's cleanup takes the
 * attributes off, so a season never follows the visitor into a shell that leaves it out.
 *
 * The effect (its canvas, and the floating switch of the focused scope) renders in the browser
 * only, right after hydration: the server's HTML never depends on the path. That path cannot be
 * trusted there: on Vercel, a home page whose static shell was regenerated at runtime rendered
 * with a path other than "/", so the server left the canvas out while the browser, on "/", drew
 * it, and hydration failed (React error #418). The canvas waits for the page to settle anyway.
 */
export function SeasonStage({ live, scope, previews }: SeasonStageProps) {
  const pathname = usePathname();
  const preview = useSeasonPreview();
  const isReduced = useReducedMotion();
  const isOff = useEffectsOff();
  const isHydrated = useSyncExternalStore(subscribeToNothing, isBrowser, isServer);
  const season = (previews ? preview : null) ?? live;
  const marks = season ? seasonMarks(season, pathname, scope, isReduced) : null;

  useLayoutEffect(() => {
    // The browser's own answer on motion: while hydrating, useReducedMotion still says false.
    const current = season ? seasonMarks(season, pathname, scope, prefersReducedMotion()) : null;
    const root = document.documentElement;
    applySeasonMarks(root, current);
    return () => applySeasonMarks(root, null);
  }, [season, pathname, scope, isReduced]);

  const effect = isHydrated ? marks?.effect : null;
  const drawn = season && effect && effect !== "none" && !isOff ? effect : null;
  const previewAccent = scope === "store" && season?.source === "preview" ? season.accent : null;

  return (
    <>
      {season && previewAccent ? <style dangerouslySetInnerHTML={{ __html: seasonAccentCss(season.id, previewAccent, true) }} /> : null}
      {season && drawn ? (
        <SeasonCanvas
          key={`${season.id}:${drawn}:${season.intensity}:${season.ink}:${isReduced}`}
          effect={drawn}
          intensity={season.intensity}
          ink={season.ink}
          still={isReduced}
        />
      ) : null}
      {scope === "focused" && effect ? <EffectsSwitch floating /> : null}
      {previews && preview ? <SeasonPreviewBar season={preview} showsHere={marks !== null} /> : null}
    </>
  );
}
