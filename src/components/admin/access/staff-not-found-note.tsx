import { KeyRound } from "lucide-react";

import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { getCurrentStaff } from "@/lib/auth";
import { cn } from "@/lib/utils";

/**
 * The not-found screen's word to staff. The admin answers 404 to a path the role may not open, the
 * same answer a missing page gets, so a lower role cannot map what exists; this note tells a staff
 * member why an admin link may have led here, and where their own areas are. It renders for active
 * staff only and is empty for everyone else, so it reveals nothing to a customer or a visitor. Reads
 * the session: render it under <Suspense fallback={null}>.
 */
export async function StaffNotFoundNote({ className }: { className?: string }) {
  const staff = await getCurrentStaff();
  if (!staff) return null;
  return (
    <p role="note" className={cn("flex max-w-[56ch] items-start gap-3 border-l-2 border-line-strong py-1 pl-4 text-small text-fg", className)}>
      <KeyRound {...ICON_PROPS} className="mt-0.5 size-4 shrink-0 text-fg-muted" />
      <span className="min-w-0">
        If you expected an admin page here, your role, {staff.access.roleName}, may not open it.{" "}
        <TextLink href={routes.admin()}>The overview</TextLink> lists what you can open.
      </span>
    </p>
  );
}
