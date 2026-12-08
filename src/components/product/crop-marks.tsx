import { cn } from "@/lib/utils";

const CORNERS = [
  "top-0 left-0 border-t border-l",
  "top-0 right-0 border-t border-r",
  "bottom-0 left-0 border-b border-l",
  "bottom-0 right-0 border-b border-r",
] as const;

export interface CropMarksProps {
  /** Length of each arm: `size-4` by default. */
  sizeClassName?: string;
  className?: string;
}

/**
 * Registration marks at the four corners of a figure, as on a print sheet: they frame a picture on
 * the page's own ground without drawing a box around it. Decorative.
 */
export function CropMarks({ sizeClassName = "size-4", className }: CropMarksProps) {
  return (
    <span aria-hidden="true" className={cn("pointer-events-none absolute inset-0", className)}>
      {CORNERS.map((corner) => (
        <span key={corner} className={cn("absolute border-line-strong", sizeClassName, corner)} />
      ))}
    </span>
  );
}
