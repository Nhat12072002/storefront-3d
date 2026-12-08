import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type DividerTone = "default" | "strong" | "accent";

export interface DividerProps {
  orientation?: "horizontal" | "vertical";
  tone?: DividerTone;
  /** Short mono text centred in a gap of the rule ("or"). Horizontal only. */
  label?: ReactNode;
  /** Purely visual rules (inside a composition) are hidden from assistive technology. */
  isDecorative?: boolean;
  className?: string;
}

const TONES: Record<DividerTone, string> = {
  default: "bg-line",
  strong: "bg-line-strong",
  accent: "bg-accent-line",
};

/** The 1 px hairline of the system. Rules separate; they never decorate. */
export function Divider({
  orientation = "horizontal",
  tone = "default",
  label,
  isDecorative = false,
  className,
}: DividerProps) {
  const semantics = isDecorative
    ? { "aria-hidden": true as const }
    : { role: "separator", "aria-orientation": orientation };

  if (label && orientation === "horizontal") {
    return (
      <div {...semantics} className={cn("flex items-center gap-4", className)}>
        <span className={cn("h-px flex-1", TONES[tone])} />
        <span className="type-label text-fg-muted">{label}</span>
        <span className={cn("h-px flex-1", TONES[tone])} />
      </div>
    );
  }

  return (
    <div
      {...semantics}
      className={cn(orientation === "horizontal" ? "h-px w-full" : "w-px self-stretch", TONES[tone], className)}
    />
  );
}
