"use client";

import { useLayoutEffect } from "react";

/**
 * The admin keeps the store's shipped design whatever the saved appearance is: its tables, forms
 * and charts are tools, and a theme that is being tried out (or one imported with a mistake) must
 * never make the page that fixes it hard to read. The appearance's stylesheet applies only while
 * <html> has no `data-area="admin"` (src/domain/appearance/css.ts), and this sets it.
 *
 * Two paths set it: ADMIN_AREA_SCRIPT runs while the admin's HTML is parsed, before its first paint;
 * the layout effect covers client navigation. Next keeps a layout that was left mounted in a hidden
 * Activity, which runs the effect's cleanup, so returning to the store removes the attribute again.
 */
export const ADMIN_AREA_ATTRIBUTE = "data-area";
export const ADMIN_AREA_SCRIPT = `document.documentElement.setAttribute("${ADMIN_AREA_ATTRIBUTE}","admin")`;

export function AdminArea() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute(ADMIN_AREA_ATTRIBUTE, "admin");
    return () => root.removeAttribute(ADMIN_AREA_ATTRIBUTE);
  }, []);
  return null;
}
