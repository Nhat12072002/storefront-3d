"use client";

import { useEffect } from "react";

/** The fragment as an element id; a malformed escape is not an id on this page. */
function readTargetId(hash: string): string | null {
  try {
    return decodeURIComponent(hash.slice(1)) || null;
  } catch {
    return null;
  }
}

/**
 * Opens the question a link points at (/faq#<question-id>). Fragment navigation scrolls to the
 * question's <details> but only opens the details around a target, never the target itself, so the
 * answer stayed folded. It runs once the page is in place and on every hash change, and renders
 * nothing: without JavaScript the question is still the scroll target.
 */
export function OpenLinkedQuestion() {
  useEffect(() => {
    const openTarget = () => {
      const id = readTargetId(window.location.hash);
      const target = id ? document.getElementById(id) : null;
      if (target instanceof HTMLDetailsElement) target.open = true;
    };
    openTarget();
    window.addEventListener("hashchange", openTarget);
    return () => window.removeEventListener("hashchange", openTarget);
  }, []);

  return null;
}
