import { Lock } from "lucide-react";
import type { ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { ALL_PERMISSIONS, type Sensitivity } from "@/domain/access/permissions";
import { cn } from "@/lib/utils";
import type { StaffRoleSummaryDTO } from "@/types/access";

/*
 * How the roles area words and marks a role. Plain markup without hooks, so the server pages and the
 * client editor draw the same marks.
 */

export const SENSITIVITY_LABELS: Readonly<Record<Sensitivity, string>> = {
  money: "Money",
  personal: "Personal data",
  storefront: "Storefront",
  access: "Access",
  bulk: "Bulk export",
};

/** "28 of 42". */
export function permissionCountLabel(count: number): string {
  return `${count} of ${ALL_PERMISSIONS.length}`;
}

const MARK_LABELS: Readonly<Record<NonNullable<StaffRoleSummaryDTO["mark"]>, string>> = {
  fixed: "Fixed",
  preset: "Preset",
};

/** "Fixed" with the lock for Owner, "Preset" for the other preset roles, nothing for a role made here. */
export function RoleMark({ mark, className }: { mark: StaffRoleSummaryDTO["mark"]; className?: string }) {
  if (!mark) return null;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-xs border border-line-strong px-2 type-label whitespace-nowrap text-fg-muted",
        className,
      )}
    >
      {mark === "fixed" ? <Lock {...ICON_PROPS} className="size-3" /> : null}
      {MARK_LABELS[mark]}
    </span>
  );
}

/** What a key puts at stake, as the small labels beside it. */
export function SensitivityLabels({ sensitivity }: { sensitivity: readonly Sensitivity[] }) {
  if (sensitivity.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {sensitivity.map((tag) => (
        <span
          key={tag}
          className={cn(
            "rounded-xs border px-1.5 py-0.5 type-label whitespace-nowrap",
            // Money and access are what a reviewer must not miss: drawn darker than the rest.
            tag === "money" || tag === "access" ? "border-line-strong text-fg" : "border-line text-fg-muted",
          )}
        >
          {SENSITIVITY_LABELS[tag]}
        </span>
      ))}
    </span>
  );
}

/** The top of a role sheet that cannot be changed here: why. */
export function RoleNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      role="note"
      className={cn(
        "flex items-start gap-3 border border-dashed border-line-strong px-4 py-3 text-small text-fg-muted",
        className,
      )}
    >
      <Lock {...ICON_PROPS} className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
