"use client";

import { useEffect, type RefObject } from "react";

/**
 * Closes any open <dialog> inside `hostRef` when the component unmounts or its route is hidden.
 *
 * Next keeps a route mounted in <Activity mode="hidden"> after navigating away, which runs effect
 * cleanups but leaves the DOM alone. A modal <dialog> left open there would keep the next page
 * inert, so a dialog opened on an account page is closed when the reader leaves (the back button
 * while it is open). Closing fires the dialog's `close` event, which resets the owner's state.
 */
export function useCloseDialogsOnHide(hostRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const host = hostRef.current;
    return () => {
      host?.querySelectorAll("dialog").forEach((dialog) => {
        if (dialog.open) dialog.close();
      });
    };
  }, [hostRef]);
}
