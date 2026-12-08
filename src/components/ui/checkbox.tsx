"use client";

import { Check } from "lucide-react";
import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface CheckboxProps extends Omit<ComponentPropsWithRef<"input">, "type" | "children"> {
  label: ReactNode;
  /** Extra detail under the label, linked with aria-describedby. */
  description?: ReactNode;
}

/** Native checkbox, drawn square with a blueprint fill when checked. The whole row is the 44 px target. */
export function Checkbox({ label, description, className, id, ...props }: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descriptionId = description ? `${inputId}-description` : undefined;

  return (
    <div className={cn("flex flex-col", className)}>
      <label
        htmlFor={inputId}
        className="flex min-h-11 items-start gap-3 py-2.5 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
      >
        <span className="relative mt-0.5 flex size-5 shrink-0">
          <input
            id={inputId}
            type="checkbox"
            aria-describedby={descriptionId}
            className="peer size-5 appearance-none rounded-xs border border-control bg-field transition-[background-color,border-color] duration-fast ease-standard hover:border-fg checked:border-accent-fill checked:bg-accent-fill checked:hover:border-accent-fill-hover checked:hover:bg-accent-fill-hover focus-visible:outline-offset-2 aria-invalid:border-error disabled:cursor-not-allowed"
            {...props}
          />
          <Check
            aria-hidden="true"
            focusable="false"
            strokeWidth={2.25}
            className="pointer-events-none absolute inset-0 m-auto size-3.5 text-on-accent opacity-0 transition-opacity duration-fast peer-checked:opacity-100"
          />
        </span>
        <span className="text-body text-fg">{label}</span>
      </label>
      {description ? (
        <p id={descriptionId} className="-mt-1.5 pb-1 pl-8 text-caption text-fg-muted">
          {description}
        </p>
      ) : null}
    </div>
  );
}
