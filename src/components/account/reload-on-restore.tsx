"use client";

import { useEffect } from "react";

/** Written by SignOutButton; the other tabs of this browser receive it as a `storage` event. */
export const SIGNED_OUT_STORAGE_KEY = "sotto:signed-out";

/** Set once the listeners are on: they stay for the life of the document. */
let isArmed = false;
/** Set once the document reloads itself: no page may then ask to stay, or a Cancel would leave it hidden. */
let isReloading = false;

function reloadHidden(): void {
  isReloading = true;
  document.documentElement.style.visibility = "hidden";
  window.location.reload();
}

/** Brought back from the back/forward cache: reload, before the router draws the pages it kept. */
export function reloadIfRestored(event: PageTransitionEvent): void {
  if (!event.persisted) return;
  event.stopImmediatePropagation();
  reloadHidden();
}

/** Signed out in another tab of this browser: this tab may still show the account, so reload. */
export function reloadIfSignedOutElsewhere(event: StorageEvent): void {
  if (event.key === SIGNED_OUT_STORAGE_KEY) reloadHidden();
}

/** Lets the reload go: a page that would ask to stay (a picture run in progress) is not asked. */
export function letReloadGo(event: BeforeUnloadEvent): void {
  if (isReloading) event.stopImmediatePropagation();
}

/** Adds the listeners once per document and never removes them. */
export function armReloadOnRestore(): void {
  if (isArmed) return;
  isArmed = true;
  window.addEventListener("pageshow", reloadIfRestored, { capture: true });
  window.addEventListener("beforeunload", letReloadGo, { capture: true });
  window.addEventListener("storage", reloadIfSignedOutElsewhere);
}

/**
 * Reloads the document when the browser brings it back from its back/forward cache, once a page with
 * a signed-in person's data has been shown in it, and when they sign out in another tab of this
 * browser. Such a copy is the document as the reader left it, with their orders, addresses, lists or
 * customers, and the router draws the pages it kept without asking the server: after signing out on
 * a shared computer, Back (or the other tab) would show them again. The reload asks the server,
 * which sends a signed-out visitor to sign in (or shows the page a guest sees) and shows a signed-in
 * one the page as it is now; the old copy stays hidden until then. Rendered by the account and admin
 * layouts, by checkout, by the order confirmation and by the header's account link while someone is
 * signed in; it draws nothing.
 *
 * The listeners stay on for the life of the document, even once their page is left: Next keeps a
 * visited page in the document (hidden), so a restored copy can still draw it. The `pageshow` one
 * captures, so it runs before the router's own handler, and stops it: that handler would restore the
 * router and draw the page from memory, racing the reload. The `beforeunload` one is added first, so
 * no later listener can turn the reload into a "Reload site?" prompt whose Cancel leaves a blank page.
 */
export function ReloadOnRestore() {
  useEffect(armReloadOnRestore, []);
  return null;
}
