import { Lock } from "lucide-react";
import type { ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/*
 * What a sheet says about the parts a role may not change. The words come from the server
 * (viewOnlyMessage in src/domain/access/messages.ts, the catalog's src/server/admin/catalog/sheet-access.ts),
 * which also decides what is locked: a Client Component never sees the role's permissions, so these
 * only draw them. Plain markup without hooks, so server and client sections can both use them.
 */

export interface ViewOnlyNoteProps {
  /** The sentence from the server: "View only. Your role, Viewer, can't change coupons." */
  children: ReactNode;
  /** For the inert controls it explains: their `aria-describedby`. */
  id?: string;
  className?: string;
}

/**
 * The top of a sheet that does not save as a whole: why, and what the role may still change. It
 * comes before any control that looks inert, so a missing Save reads as a decision, not a fault.
 */
export function ViewOnlyNote({ children, id, className }: ViewOnlyNoteProps) {
  return (
    <p
      id={id}
      role="note"
      className={cn(
        "flex items-start gap-3 border border-dashed border-line-strong px-4 py-3 text-small text-fg-muted",
        className,
      )}
    >
      <Lock {...ICON_PROPS} className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/**
 * Why the controls of a group are locked: "Prices are locked for your role, Catalog editor. Someone
 * with 'Change prices' can edit them." The locked controls name it with aria-describedby.
 */
export function LockedNote({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  return (
    <p id={id} className={cn("flex max-w-[64ch] items-start gap-2 text-caption text-fg-muted", className)}>
      <Lock {...ICON_PROPS} className="mt-px size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/**
 * A locked text box keeps its value readable but reads as fixed: no darker rule on hover, and the
 * arrow cursor. Added to Input and Textarea with `readOnly`.
 */
export const LOCKED_CONTROL_CLASSES = "read-only:cursor-default read-only:text-fg-muted read-only:hover:border-b-control";

/**
 * What a locked choice posts in its place: a disabled control posts nothing, so its current values go
 * in hidden fields of the same name, and the form stays whole.
 */
export function LockedValues({ name, values }: { name: string; values: readonly string[] }) {
  return values.map((value) => <input key={value} type="hidden" name={name} value={value} />);
}
