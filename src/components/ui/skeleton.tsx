import { cn } from "@/lib/utils";

export interface SkeletonProps {
  /** Size and shape of the placeholder; match the content it stands for (aspect-square, h-6 w-40). */
  className?: string;
}

/**
 * Loading placeholder in the shape of the content that is coming. It breathes three times and then
 * rests (no endless loops). Hidden from assistive technology: put a VisuallyHidden "Loading …" with
 * role="status" on the group it belongs to.
 */
export function Skeleton({ className }: SkeletonProps) {
  return <span aria-hidden="true" className={cn("block animate-skeleton rounded-xs bg-fg/8", className)} />;
}
