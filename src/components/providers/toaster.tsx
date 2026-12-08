"use client";

import { AnimatePresence, motion } from "motion/react";
import { useSyncExternalStore } from "react";

import { DURATION, EASE } from "@/components/motion/tokens";
import { ToastCard } from "@/components/ui/toast";
import {
  dismissToast,
  getAnnouncements,
  getServerAnnouncements,
  getServerToasts,
  getToasts,
  subscribeToToasts,
} from "@/components/ui/toast-store";

/** Toasts rise in from below; leaving is quicker than arriving. */
const ENTER = { opacity: 0, y: 16 };
const VISIBLE = { opacity: 1, y: 0 };
const EXIT = { opacity: 0, y: 8, transition: { duration: DURATION.base, ease: EASE.in } };

/**
 * The two live regions (polite and assertive) that `announce()` and `toast()` speak through, and
 * the visible toast stack: bottom centre on phones, bottom right from sm. Mounted once, in the root
 * providers.
 */
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToToasts, getToasts, getServerToasts);
  const announcements = useSyncExternalStore(subscribeToToasts, getAnnouncements, getServerAnnouncements);

  return (
    <>
      <div className="sr-only">
        <div role="status" aria-live="polite" aria-atomic="true">
          {announcements.polite}
        </div>
        <div role="alert" aria-live="assertive" aria-atomic="true">
          {announcements.assertive}
        </div>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-toast flex flex-col items-stretch gap-2 p-3 sm:items-end sm:p-6">
        <AnimatePresence initial={false}>
          {toasts.map((record) => (
            <motion.div
              key={record.id}
              layout
              initial={ENTER}
              animate={VISIBLE}
              exit={EXIT}
              className="pointer-events-auto w-full sm:w-96"
            >
              <ToastCard toast={record} onDismiss={() => dismissToast(record.id)} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
