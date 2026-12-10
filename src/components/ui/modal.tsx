"use client";

import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from "react";

import { getFocusableElements, wrapTabFocus } from "@/components/ui/focus";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";
import { cn } from "@/lib/utils";

export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Id of the visible title. */
  labelledBy: string;
  describedBy?: string;
  /** Element to focus on open; defaults to the first focusable element (usually the close button). */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Position, size and enter/exit transition of the <dialog> (Dialog and Drawer pass these). */
  className?: string;
  children: ReactNode;
}

/**
 * Base of Dialog and Drawer, on the native modal <dialog>: the browser puts it in the top layer and
 * makes the page behind inert. On top of that: Tab wraps inside, Escape and a press on the backdrop
 * close, focus returns to the opener, and the page stops scrolling (useLockBodyScroll, which also
 * pauses Lenis). The `open` prop is the single source of truth. A modal whose route is hidden or
 * unmounted while it is open closes itself.
 */
export function Modal({ open, onOpenChange, labelledBy, describedBy, initialFocusRef, className, children }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const isBackdropPressRef = useRef(false);
  useLockBodyScroll(open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      (initialFocusRef?.current ?? getFocusableElements(dialog)[0])?.focus();
      return;
    }
    if (!open && dialog.open) {
      dialog.close();
      returnFocusRef.current?.focus({ preventScroll: true });
      returnFocusRef.current = null;
    }
  }, [open, initialFocusRef]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const returnFocus = returnFocusRef;
    return () => {
      // Next keeps a route the visitor left mounted in a hidden <Activity>: its effects clean up but
      // its DOM stays. A modal <dialog> still open there would keep the next page inert (the cart
      // drawer's Check out link), so it closes here, and its `close` event tells the owner.
      if (dialog?.open) dialog.close();
      // Unmounted or hidden while open (a route change): give focus back instead of leaving it on <body>.
      returnFocus.current?.focus({ preventScroll: true });
    };
  }, []);

  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    onOpenChange(false);
  };

  const handleClose = () => {
    if (open) onOpenChange(false);
  };

  // A press that starts and ends on the backdrop closes; a text selection dragged out of the panel does not.
  const handlePointerDown = (event: PointerEvent<HTMLDialogElement>) => {
    isBackdropPressRef.current = event.target === event.currentTarget;
  };

  const handleClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (isBackdropPressRef.current && event.target === event.currentTarget) onOpenChange(false);
    isBackdropPressRef.current = false;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    wrapTabFocus(event.nativeEvent, event.currentTarget);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      data-lenis-prevent=""
      onCancel={handleCancel}
      onClose={handleClose}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={cn(
        "fixed m-0 max-h-none max-w-none overflow-visible border-0 bg-transparent p-0 text-fg backdrop:bg-transparent backdrop:transition-[background-color,overlay,display] backdrop:transition-discrete backdrop:duration-slow backdrop:ease-out open:backdrop:bg-scrim starting:open:backdrop:bg-transparent",
        className,
      )}
    >
      {children}
    </dialog>
  );
}
