"use client";

import type { ComponentPropsWithRef } from "react";

import { FIELD_CONTROL_CLASSES } from "@/components/ui/control-styles";
import { useFieldControlProps } from "@/components/ui/field";
import { cn } from "@/lib/utils";

export type TextareaProps = ComponentPropsWithRef<"textarea">;

/** Multi-line text (contact message, review). Resizes vertically only, so it never breaks the grid. */
export function Textarea({ className, rows = 5, ...props }: TextareaProps) {
  const fieldProps = useFieldControlProps(props);

  return (
    <textarea
      rows={rows}
      {...props}
      {...fieldProps}
      className={cn(FIELD_CONTROL_CLASSES, "min-h-32 resize-y py-3 leading-relaxed", className)}
    />
  );
}
