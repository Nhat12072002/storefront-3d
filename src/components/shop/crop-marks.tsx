import { cn } from "@/lib/utils";

const CORNERS = [
  "top-0 left-0 border-t border-l",
  "top-0 right-0 border-t border-r",
  "bottom-0 left-0 border-b border-l",
  "bottom-0 right-0 border-b border-r",
] as const;

export interface CropMarksProps {
  /** Placement of the marked frame inside the positioned parent (default: 0.75rem in from each edge). */
  className?: string;
}

/**
 * Four blueprint corner marks, the registration marks of a print sheet, framing a picture or a
 * product without boxing it in. Decorative.
 */
export function CropMarks({ className }: CropMarksProps) {
  return (
    <span aria-hidden="true" className={cn("pointer-events-none absolute inset-3", className)}>
      {CORNERS.map((corner) => (
        <span key={corner} className={cn("absolute size-3 border-accent-line", corner)} />
      ))}
    </span>
  );
}
