import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "link";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

const BASE =
  "group/button relative inline-flex select-none items-center justify-center gap-2.5 whitespace-nowrap rounded-button font-sans font-medium tracking-[-0.005em] transition-[background-color,border-color,color,text-decoration-color,transform] duration-base ease-standard disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45";

/**
 * One primary action per view. Primary carries the accent and the magnetic drift (`--magnet-*`,
 * written by useMagnetic); secondary is an ink outline that fills on hover; ghost is for toolbars;
 * link sits in running text or under a card.
 */
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-accent-fill text-on-accent [transform:translate3d(var(--magnet-x,0px),var(--magnet-y,0px),0)] hover:bg-accent-fill-hover active:translate-y-px",
  secondary: "border border-fg text-fg hover:bg-fg hover:text-ground active:translate-y-px",
  ghost: "text-fg hover:bg-fg/8 active:bg-fg/12",
  link: "min-h-11 px-0 text-accent underline decoration-current/35 decoration-1 underline-offset-[0.32em] hover:decoration-current",
};

/** Every size keeps the 44 px touch target. */
const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-11 px-4 text-small",
  md: "min-h-13 px-6 text-small",
  lg: "min-h-15 px-8 text-body",
};

/** Class names of a button, for <button>, <a> and next/link alike. */
export function buttonStyles({ variant = "primary", size = "md", className }: ButtonStyleOptions = {}): string {
  return cn(BASE, SIZES[size], VARIANTS[variant], className);
}

/** The label moves a little further than the button: a hint of depth in the magnetic drift. */
export const BUTTON_LABEL_CLASSES =
  "relative inline-flex items-center gap-2.5 [transform:translate3d(calc(var(--magnet-x,0px)*0.35),calc(var(--magnet-y,0px)*0.35),0)] transition-transform duration-slow ease-out";

/** Trailing icons (arrows) nudge forward on hover. */
export const BUTTON_ICON_END_CLASSES =
  "inline-flex shrink-0 transition-transform duration-base ease-out group-hover/button:translate-x-0.5";
