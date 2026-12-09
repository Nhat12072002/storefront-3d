import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { cn } from "@/lib/utils";

/** One labelled control in waiting: the label line and the box, tall for a message. */
export function FieldSkeleton({ isTall = false, className }: { isTall?: boolean; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Skeleton className="h-5 w-28" />
      <Skeleton className={cn("w-full", isTall ? "h-48" : "h-13")} />
    </div>
  );
}

export interface FormSkeletonProps {
  /** The fields in waiting (FieldSkeleton), in the form's own layout. */
  children: ReactNode;
  /** Width of the button in waiting, when it is not the full width of the form. */
  buttonClassName?: string;
  className?: string;
}

/** Stands in for a help form while the page reads its link: the shape of the fields, then the button. */
export function FormSkeleton({ children, buttonClassName, className }: FormSkeletonProps) {
  return (
    <div role="status" className={cn("flex flex-col gap-6", className)}>
      <VisuallyHidden>Loading the form</VisuallyHidden>
      {children}
      <Skeleton className={cn("mt-2 h-15 w-full", buttonClassName)} />
    </div>
  );
}
