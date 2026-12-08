"use client";

import { X } from "lucide-react";
import { useId, type ReactNode, type RefObject } from "react";

import { IconButton } from "@/components/ui/icon-button";
import { ICON_PROPS } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

export type DrawerSide = "right" | "left" | "bottom";

export interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** right: cart, filters on desktop. left: mobile navigation. bottom: sheet for phones (filters, sort). */
  side?: DrawerSide;
  /** Sticky footer for the main action ("Check out", "Show 24 results"). */
  footer?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Scrolls inside the drawer. Stays mounted while closed. */
  children?: ReactNode;
}

const SIDES: Record<DrawerSide, string> = {
  right:
    "inset-y-0 right-0 left-auto h-dvh w-[min(100vw,30rem)] translate-x-full open:translate-x-0 starting:open:translate-x-full",
  left: "inset-y-0 right-auto left-0 h-dvh w-[min(100vw,24rem)] -translate-x-full open:translate-x-0 starting:open:-translate-x-full",
  bottom:
    "inset-x-0 top-auto bottom-0 h-auto max-h-[88dvh] w-full translate-y-full open:translate-y-0 starting:open:translate-y-full",
};

const PANEL_EDGE: Record<DrawerSide, string> = {
  right: "border-l",
  left: "border-r",
  bottom: "border-t",
};

/** Panel that slides in from an edge, on stone, with header, scrolling body and optional footer. */
export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  side = "right",
  footer,
  initialFocusRef,
  children,
}: DrawerProps) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const descriptionId = description ? `${baseId}-description` : undefined;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      labelledBy={titleId}
      describedBy={descriptionId}
      initialFocusRef={initialFocusRef}
      className={cn(
        "transition-[translate,overlay,display] transition-discrete duration-slow ease-in-out",
        SIDES[side],
      )}
    >
      <div className={cn("ground-stone flex h-full max-h-[inherit] flex-col border-line", PANEL_EDGE[side])}>
        <header className="flex items-start justify-between gap-6 border-b border-line py-4 pr-3 pl-6">
          <div className="flex min-h-11 flex-col justify-center gap-1">
            <h2 id={titleId} className="text-title-sm">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="text-caption text-fg-muted">
                {description}
              </p>
            ) : null}
          </div>
          <IconButton label="Close" icon={<X {...ICON_PROPS} className="size-5" />} onClick={() => onOpenChange(false)} />
        </header>
        <div data-lenis-prevent="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-6">
          {children}
        </div>
        {footer ? <footer className="border-t border-line px-6 py-5">{footer}</footer> : null}
      </div>
    </Modal>
  );
}
