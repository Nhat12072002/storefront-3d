"use client";

import { useEffect } from "react";

/** Number of mounted overlays that currently ask for a locked page (a drawer can open a dialog). */
let activeLockCount = 0;

/**
 * Stops the page behind an overlay from scrolling while `isLocked` is true.
 *
 * The lock is an attribute on `<html>` (`data-scroll-locked`); globals.css turns it into
 * `overflow: hidden`. The root keeps a stable scrollbar gutter, so locking never shifts the layout.
 */
export function useLockBodyScroll(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked) return;

    const root = document.documentElement;
    activeLockCount += 1;
    root.dataset.scrollLocked = "true";

    return () => {
      activeLockCount -= 1;
      if (activeLockCount === 0) delete root.dataset.scrollLocked;
    };
  }, [isLocked]);
}
