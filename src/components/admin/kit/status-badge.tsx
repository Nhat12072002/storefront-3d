import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type StatusTone = "neutral" | "accent" | "positive" | "warning" | "error";

/**
 * A dot and a mono word, like OrderStatusBadge, so mixed columns read as one legend: blueprint for
 * something in motion or highlighted, green for done and good, amber for waiting on someone, the
 * error tone for a problem, muted ink for stopped or quiet. The dot follows the text colour.
 */
const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: "text-fg-muted",
  accent: "text-accent",
  positive: "text-success",
  warning: "text-warning",
  error: "text-error",
};

export interface StatusBadgeProps {
  tone?: StatusTone;
  className?: string;
  /** One or two words in sentence case: "Published", "Awaiting review". */
  children: ReactNode;
}

/** The state of a record that is not an order (orders have OrderStatusBadge). Words, never colour alone. */
export function StatusBadge({ tone = "neutral", className, children }: StatusBadgeProps) {
  // The "success" tone is the dot-and-word form of Badge; the colour comes from the tone class.
  return (
    <Badge tone="success" className={cn(TONE_CLASSES[tone], className)}>
      {children}
    </Badge>
  );
}
