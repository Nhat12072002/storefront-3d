import { cookies } from "next/headers";

import { appearanceStylesheet, contrastChecks, STORE_SCOPE_SELECTOR, type Appearance } from "@/domain/appearance";
import { COOKIE_NAMES } from "@/lib/cookies";
import { getAppearancePreview } from "@/server/admin";

import { PreviewRibbon } from "./preview-ribbon";

/**
 * Doubling :root outranks the saved appearance's `:root:not(…)` rule wherever both apply, so the
 * draft wins without !important and the admin (excluded by the same :not) still keeps its design.
 */
export const PREVIEW_SCOPE_SELECTOR = `:root${STORE_SCOPE_SELECTOR}`;

/** Tokens and attributes of the draft, for the ribbon to apply on the document root. */
function previewAttributes(appearance: Appearance): Record<string, string | null> {
  return {
    "data-theme": appearance.template,
    "data-mode": appearance.mode,
    "data-motion": appearance.motion.reduceEffects ? "reduced" : null,
  };
}

/**
 * The draft appearance an administrator is previewing, over the saved one, with the ribbon that
 * says so. Only for the administrator whose draft it is: the cookie merely asks for the lookup, and
 * getAppearancePreview checks the session. Request-time, so the layouts render it under <Suspense>
 * with no fallback; everyone else gets nothing and the static shell is untouched.
 */
export async function AppearancePreview() {
  const jar = await cookies();
  if (!jar.has(COOKIE_NAMES.appearancePreview)) return null;
  const draft = await getAppearancePreview();
  if (!draft) return null;
  const failing = contrastChecks(draft).filter((check) => !check.passes).length;
  return (
    <>
      <style id="store-appearance-preview" dangerouslySetInnerHTML={{ __html: appearanceStylesheet(draft, PREVIEW_SCOPE_SELECTOR) }} />
      <PreviewRibbon attributes={previewAttributes(draft)} failingPairs={failing} />
    </>
  );
}
