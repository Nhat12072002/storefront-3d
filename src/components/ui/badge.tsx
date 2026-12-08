import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "strong" | "accent" | "success" | "warning" | "error";

export interface BadgeProps {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}

/**
 * neutral: hairline outline ("New").  strong: ink chip ("Limited edition", "Sale").
 * accent: blueprint outline, at most one per view ("Featured").
 * success / warning / error: status text with a dot ("In stock", "Low stock", "Sold out").
 */
const TONES: Record<BadgeTone, string> = {
  neutral: "border border-line-strong text-fg",
  strong: "bg-fg text-ground",
  accent: "border border-accent-line text-accent",
  success: "text-success",
  warning: "text-warning",
  error: "text-error",
};

const STATUS_TONES = new Set<BadgeTone>(["success", "warning", "error"]);

/** Small mono label. Words, not icons; never the only place a state is stated. */
export function Badge({ tone = "neutral", className, children }: BadgeProps) {
  const isStatus = STATUS_TONES.has(tone);

  return (
    <span
      className={cn(
        "type-label inline-flex h-6 items-center gap-1.5 rounded-xs whitespace-nowrap",
        isStatus ? "px-0" : "px-2",
        TONES[tone],
        className,
      )}
    >
      {isStatus ? <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}
