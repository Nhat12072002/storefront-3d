import type { ComponentPropsWithRef, ReactNode } from "react";

import { cn } from "@/lib/utils";

export type IconButtonVariant = "ghost" | "outline" | "solid" | "accent";
export type IconButtonSize = "md" | "lg";

export interface IconButtonProps extends Omit<ComponentPropsWithRef<"button">, "children" | "aria-label"> {
  /** Accessible name, required: an icon alone says nothing to a screen reader ("Close", "Open search"). */
  label: string;
  /** A lucide icon with ICON_PROPS, sized `size-5`. */
  icon: ReactNode;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  shape?: "square" | "circle";
}

const VARIANTS: Record<IconButtonVariant, string> = {
  ghost: "text-fg hover:bg-fg/8 active:bg-fg/12",
  outline: "border border-line-strong text-fg hover:border-fg active:bg-fg/8",
  solid: "bg-fg text-ground hover:bg-fg/85",
  accent: "bg-accent-fill text-on-accent hover:bg-accent-fill-hover",
};

/** Both sizes meet the 44 px touch target. */
const SIZES: Record<IconButtonSize, string> = {
  md: "size-11",
  lg: "size-13",
};

/** Square (default) in toolbars and steppers; circle for floating controls over a picture. */
export function IconButton({
  label,
  icon,
  variant = "ghost",
  size = "md",
  shape = "square",
  type = "button",
  className,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center transition-[background-color,border-color,color] duration-base ease-standard disabled:cursor-not-allowed disabled:opacity-40",
        shape === "circle" ? "rounded-full" : "rounded-xs",
        SIZES[size],
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {icon}
    </button>
  );
}
