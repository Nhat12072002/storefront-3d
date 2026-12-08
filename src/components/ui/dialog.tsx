"use client";

import { X } from "lucide-react";
import { useId, type ReactNode, type RefObject } from "react";

import { IconButton } from "@/components/ui/icon-button";
import { ICON_PROPS } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

export type DialogSize = "sm" | "md" | "lg";

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Actions, right-aligned under a hairline: secondary first, primary last. */
  footer?: ReactNode;
  size?: DialogSize;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Stays mounted while closed: mount heavy content (3D, long lists) only when `open`. */
  children?: ReactNode;
}

const WIDTHS: Record<DialogSize, string> = {
  sm: "w-[min(100%_-_2*var(--spacing-margin),28rem)]",
  md: "w-[min(100%_-_2*var(--spacing-margin),36rem)]",
  lg: "w-[min(100%_-_2*var(--spacing-margin),48rem)]",
};

/** Centred modal on a stone panel: confirmations, short forms, quick view. */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  footer,
  size = "md",
  initialFocusRef,
  children,
}: DialogProps) {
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
        "inset-0 m-auto h-fit max-h-[calc(100dvh_-_2*var(--spacing-margin))] translate-y-4 overflow-y-auto opacity-0 transition-[opacity,translate,overlay,display] transition-discrete duration-slow ease-out open:translate-y-0 open:opacity-100 starting:open:translate-y-4 starting:open:opacity-0",
        WIDTHS[size],
      )}
    >
      <div className="ground-stone flex flex-col gap-6 border border-line p-6 md:p-8">
        <header className="flex items-start justify-between gap-6">
          <div className="flex flex-col gap-2 pt-1">
            <h2 id={titleId} className="text-title">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="text-body text-fg-muted">
                {description}
              </p>
            ) : null}
          </div>
          <IconButton
            label="Close"
            icon={<X {...ICON_PROPS} className="size-5" />}
            onClick={() => onOpenChange(false)}
            className="-mt-2 -mr-3"
          />
        </header>
        {children ? <div>{children}</div> : null}
        {footer ? (
          <footer className="flex flex-wrap justify-end gap-3 border-t border-line pt-6">{footer}</footer>
        ) : null}
      </div>
    </Modal>
  );
}
