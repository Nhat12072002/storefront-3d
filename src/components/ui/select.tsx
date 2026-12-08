"use client";

import { ChevronDown } from "lucide-react";
import type { ComponentPropsWithRef } from "react";

import { FIELD_CONTROL_CLASSES, FIELD_CONTROL_HEIGHT } from "@/components/ui/control-styles";
import { useFieldControlProps } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

export type SelectProps = ComponentPropsWithRef<"select">;

/**
 * Native select, styled like Input. Native keeps the platform picker on phones and full keyboard
 * and screen-reader support everywhere. Children are <option> elements.
 */
export function Select({ className, children, ...props }: SelectProps) {
  const fieldProps = useFieldControlProps(props);

  return (
    <div className="relative">
      <select
        {...props}
        {...fieldProps}
        className={cn(FIELD_CONTROL_CLASSES, FIELD_CONTROL_HEIGHT, "appearance-none pr-11", className)}
      >
        {children}
      </select>
      <ChevronDown
        {...ICON_PROPS}
        className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-fg-muted"
      />
    </div>
  );
}
