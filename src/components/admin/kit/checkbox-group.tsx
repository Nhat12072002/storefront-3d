import { AlertCircle } from "lucide-react";
import type { ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

export interface CheckboxGroupProps {
  /** Names the group: "Collections", or a role matrix block's number and area. */
  legend: ReactNode;
  /** Help under the boxes, after any error. */
  hint?: ReactNode;
  /** The server's message about the group; the first box carries `aria-invalid`. */
  error?: string;
  className?: string;
  /** Checkbox elements, in a grid when there are many. */
  children: ReactNode;
}

/**
 * A fieldset of checkboxes with the legend, error and hint of RadioGroup. Plain markup without
 * hooks, so server and client forms both use it.
 */
export function CheckboxGroup({ legend, hint, error, className, children }: CheckboxGroupProps) {
  return (
    <fieldset className={cn("flex min-w-0 flex-col", className)}>
      <legend className="mb-2 text-small font-medium text-fg">{legend}</legend>
      {children}
      {error ? (
        <p className="mt-2 flex items-start gap-2 text-caption text-error">
          <AlertCircle {...ICON_PROPS} className="mt-px size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
      {hint ? <p className="mt-2 text-caption text-fg-muted">{hint}</p> : null}
    </fieldset>
  );
}
