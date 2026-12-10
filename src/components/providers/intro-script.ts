/**
 * Inline <head> script for the "letters-assemble" signature moment.
 *
 * It runs before the first paint, so the wordmark never flashes in its resting state and then jumps.
 * It sets `data-intro` on <html> once per visit (tab session) unless the visitor prefers reduced
 * motion or the store's appearance reduces effects (`data-motion="reduced"`, set by the root layout); globals.css animates `.wordmark[data-assemble]` letters only while that attribute is set.
 * Without JavaScript nothing is set and the wordmark simply rests in place.
 */

/** sessionStorage key: the wordmark assembles once per visit. */
export const INTRO_STORAGE_KEY = "sotto:intro-played";

/** Attribute on <html> that switches the intro animation on. */
export const INTRO_ATTRIBUTE = "data-intro";

/**
 * How long the attribute stays: the last letter starts after 4 x 70 ms + 160 ms and runs 1400 ms;
 * the baseline fades out by 2000 ms. Removing it later means wordmarks mounted afterwards (another
 * page, the footer) stay still.
 */
const INTRO_DURATION_MS = 2600;

export const INTRO_SCRIPT = `(function(){try{var d=document.documentElement;if(window.matchMedia("(prefers-reduced-motion: reduce)").matches||d.getAttribute("data-motion")==="reduced")return;var s=window.sessionStorage;if(s.getItem("${INTRO_STORAGE_KEY}"))return;s.setItem("${INTRO_STORAGE_KEY}","1");d.setAttribute("${INTRO_ATTRIBUTE}","");window.setTimeout(function(){d.removeAttribute("${INTRO_ATTRIBUTE}")},${INTRO_DURATION_MS})}catch(e){}})();`;
