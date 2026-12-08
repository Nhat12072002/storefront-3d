"use client";

import type { ComponentPropsWithRef, ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface SwitchProps extends Omit<ComponentPropsWithRef<"input">, "type" | "role" | "children"> {
  label: ReactNode;
}

/**
 * On/off setting that applies at once ("Email me when it is back in stock"). A native checkbox with
 * role="switch", so it works in forms and with every assistive technology.
 */
export function Switch({ label, className, ...props }: SwitchProps) {
  return (
    <label
      className={cn(
        "inline-flex min-h-11 items-center gap-3 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
        className,
      )}
    >
      <span className="relative inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          className="peer h-6 w-10 appearance-none rounded-full border border-control bg-field transition-[background-color,border-color] duration-base ease-standard hover:border-fg checked:border-accent-fill checked:bg-accent-fill focus-visible:outline-offset-2 disabled:cursor-not-allowed"
          {...props}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 left-1 size-4 rounded-full bg-fg-muted transition-[translate,background-color] duration-base ease-out peer-checked:translate-x-4 peer-checked:bg-on-accent"
        />
      </span>
      <span className="text-body text-fg">{label}</span>
    </label>
  );
}
