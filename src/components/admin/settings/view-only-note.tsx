import { Eye } from "lucide-react";

import { ICON_PROPS } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

export interface ViewOnlyNoteProps {
  /** The role's own words from the server: "Your role, Viewer, can't change the appearance." */
  reason: string;
  /** For the locked controls' `aria-describedby`. */
  id?: string;
  className?: string;
}

/**
 * The top note of a settings editor the staff member may open but not change. It comes before any
 * control that looks inert, and names the role, so a missing Save reads as a decision, not a fault.
 * The reason is worded on the server: a Client Component never sees the role's permissions.
 */
export function ViewOnlyNote({ reason, id, className }: ViewOnlyNoteProps) {
  return (
    <p id={id} role="note" className={cn("flex items-start gap-3 border-l-2 border-line-strong py-1 pl-4 text-small text-fg", className)}>
      <Eye {...ICON_PROPS} className="mt-0.5 size-4 shrink-0 text-fg-muted" />
      <span className="min-w-0">
        <span className="font-medium">View only.</span> {reason}
      </span>
    </p>
  );
}
