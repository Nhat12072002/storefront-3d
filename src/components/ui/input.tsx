"use client";

import type { ComponentPropsWithRef, ReactNode } from "react";

import { FIELD_CONTROL_CLASSES, FIELD_CONTROL_HEIGHT } from "@/components/ui/control-styles";
import { useFieldControlProps } from "@/components/ui/field";
import { cn } from "@/lib/utils";

export interface InputProps extends ComponentPropsWithRef<"input"> {
  /** Decorative icon inside the left edge (search). */
  startIcon?: ReactNode;
  /** Interactive element inside the right edge (an IconButton to clear or show a password). */
  endSlot?: ReactNode;
}

/** Text input. Inside a Field it picks up its id, description and invalid state automatically. */
export function Input({ startIcon, endSlot, className, ...props }: InputProps) {
  const fieldProps = useFieldControlProps(props);

  return (
    <div className="relative flex items-center">
      {startIcon ? (
        <span className="pointer-events-none absolute left-4 inline-flex text-fg-muted">{startIcon}</span>
      ) : null}
      <input
        {...props}
        {...fieldProps}
        className={cn(
          FIELD_CONTROL_CLASSES,
          FIELD_CONTROL_HEIGHT,
          startIcon ? "pl-11" : null,
          endSlot ? "pr-13" : null,
          className,
        )}
      />
      {endSlot ? <span className="absolute right-1 inline-flex">{endSlot}</span> : null}
    </div>
  );
}
