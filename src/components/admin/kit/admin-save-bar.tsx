"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { cn } from "@/lib/utils";

/** Room left between a field scrolled into view and the top of the bar. */
const SCROLL_GAP_PX = 16;

export interface AdminSaveBarProps {
  /** Verb + object: "Save product". */
  saveLabel: string;
  /** The save is running: the button spins and ignores presses (`useActionForm().isPending`). */
  isPending: boolean;
  /** Where Cancel leads: the list or the record. No Cancel when omitted. */
  cancelHref?: string;
  cancelLabel?: string;
  /**
   * Replaces the status on the left. By default the bar watches its form and says "Unsaved
   * changes" once a field changes.
   */
  status?: ReactNode;
  /**
   * Pass the form's last server answer when it was a success (`state.status === "success" ? state : null`):
   * each new value marks the form clean again.
   */
  savedMarker?: unknown;
  /** Told each time the form turns dirty or clean, for parts of the page that wait on a save. */
  onDirtyChange?: (isDirty: boolean) => void;
  /**
   * Save without a form: the button presses this instead of submitting, so Enter in a field never
   * saves (an editor whose fields apply as they change). Pass `status` too: there is no form to watch.
   */
  onSave?: () => void;
  /** Buttons before Save, such as a preview: secondary or ghost, `size="sm"`. */
  extraActions?: ReactNode;
  className?: string;
}

/**
 * The bar that keeps a long form's save button in reach: it sticks to the bottom of the screen
 * while the form scrolls and settles at the form's end, running to the edges of the page. Render it
 * as the last child of the <form>.
 */
export function AdminSaveBar({
  saveLabel,
  isPending,
  cancelHref,
  cancelLabel = "Cancel",
  status,
  savedMarker,
  onDirtyChange,
  onSave,
  extraActions,
  className,
}: AdminSaveBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [lastMarker, setLastMarker] = useState(savedMarker);

  // A confirmed save makes the form clean: adjusted during render, as React recommends for derived resets.
  if (savedMarker !== lastMarker) {
    setLastMarker(savedMarker);
    setIsDirty(false);
  }

  const onDirtyChangeRef = useRef(onDirtyChange);
  useEffect(() => {
    onDirtyChangeRef.current = onDirtyChange;
  });
  useEffect(() => {
    onDirtyChangeRef.current?.(isDirty);
  }, [isDirty]);

  useEffect(() => {
    const form = barRef.current?.closest("form");
    if (!form) return;
    const markDirty = () => setIsDirty(true);
    const markClean = () => setIsDirty(false);
    form.addEventListener("input", markDirty);
    form.addEventListener("change", markDirty);
    form.addEventListener("reset", markClean);
    return () => {
      form.removeEventListener("input", markDirty);
      form.removeEventListener("change", markDirty);
      form.removeEventListener("reset", markClean);
    };
  }, []);

  // Keyboard focus must not land under the bar (WCAG 2.4.11): while it is mounted, the page keeps the
  // bar's height free at the bottom whenever the browser scrolls a focused field into view.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const root = document.documentElement;
    const previous = root.style.scrollPaddingBottom;
    const observer = new ResizeObserver(() => {
      root.style.scrollPaddingBottom = `${bar.offsetHeight + SCROLL_GAP_PX}px`;
    });
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.scrollPaddingBottom = previous;
    };
  }, []);

  const shownStatus =
    status ??
    (isDirty ? (
      <span className="inline-flex items-center gap-2">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-line" />
        Unsaved changes
      </span>
    ) : null);

  return (
    <div
      ref={barRef}
      className={cn(
        "sticky bottom-0 z-sticky -mx-5 mt-10 flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line-strong ground-stone px-5 py-2.5 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 xl:-mx-12 xl:px-12",
        className,
      )}
    >
      <p className="type-label text-fg-muted">{shownStatus}</p>
      <div className="ml-auto flex items-center gap-2">
        {cancelHref ? (
          <ButtonLink href={cancelHref} variant="ghost" size="sm" isMagnetic={false}>
            {cancelLabel}
          </ButtonLink>
        ) : null}
        {extraActions}
        <Button
          type={onSave ? "button" : "submit"}
          onClick={onSave}
          size="sm"
          isLoading={isPending}
          isMagnetic={false}
        >
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
