import type { ReactNode } from "react";

import {
  adminSheetNote,
  getAdminSection,
  type AdminSection,
  type AdminSectionKey,
} from "@/components/admin/shell/admin-sections";
import type { BreadcrumbItem } from "@/components/ui/breadcrumbs";
import { SheetRule } from "@/components/ui/sheet-rule";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

/** "Admin / Orders / SOT-7K4P2Q": the admin, the section, then the page's own crumbs. */
function adminTrail(section: AdminSection, crumbs: readonly BreadcrumbItem[]): BreadcrumbItem[] {
  // The overview is the admin's own page: its "Admin" crumb would only link to itself.
  if (section.key === "overview") return [{ label: "Admin" }, { label: section.label }, ...crumbs];
  const sectionCrumb: BreadcrumbItem = crumbs.length > 0 ? { label: section.label, href: section.href } : { label: section.label };
  return [{ label: "Admin", href: routes.admin() }, sectionCrumb, ...crumbs];
}

/** The rule and title band leave this much room before the page's content. */
const HEADER_CLASSES = "mb-8 flex flex-col gap-6 lg:mb-10 lg:gap-8";

export interface AdminPageHeaderProps {
  /** The section the page belongs to: names the trail and the sheet note ("Sheet 02 — Orders"). */
  section: AdminSectionKey;
  /** Crumbs after the section; the last is this page (no href). Omit on the section's own page. */
  crumbs?: readonly BreadcrumbItem[];
  /** The page's one <h1>. Same size on every admin page. */
  title: ReactNode;
  /** Beside the title: a status badge, a count. */
  meta?: ReactNode;
  /** One or two sentences under the title. */
  lead?: ReactNode;
  /** Right of the title from md, under it on phones: secondary actions first, the one primary last. */
  actions?: ReactNode;
  /** Replaces the sheet note on the right of the rule. */
  note?: ReactNode;
  /** Id of the h1, when something on the page is labelled by it. Unique per page instance. */
  titleId?: string;
  className?: string;
}

/**
 * The head of every admin page: the sheet rule with the trail and the sheet's number, then the
 * title with its meta, an optional lead, and the page's actions. Server-safe and static: on a detail
 * page render it inside the <Suspense> that reads the record, with AdminPageHeaderSkeleton as the
 * fallback.
 */
export function AdminPageHeader({
  section: sectionKey,
  crumbs = [],
  title,
  meta,
  lead,
  actions,
  note,
  titleId,
  className,
}: AdminPageHeaderProps) {
  const section = getAdminSection(sectionKey);
  return (
    <header className={cn(HEADER_CLASSES, className)}>
      <SheetRule items={adminTrail(section, crumbs)} note={note ?? adminSheetNote(section)} />
      <div className="flex flex-col gap-x-10 gap-y-5 md:flex-row md:items-end md:justify-between">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <h1 id={titleId} className="min-w-0 text-title wrap-anywhere">
              {title}
            </h1>
            {meta}
          </div>
          {lead ? <div className="max-w-[64ch] text-body text-fg-muted">{lead}</div> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div> : null}
      </div>
    </header>
  );
}

export interface AdminPageHeaderSkeletonProps {
  section: AdminSectionKey;
  /** Holds a line for the lead. */
  hasLead?: boolean;
  className?: string;
}

/**
 * The head of a detail page while its record loads: the trail up to the section (a link back to
 * the list at once) and a placeholder title.
 */
export function AdminPageHeaderSkeleton({ section: sectionKey, hasLead = false, className }: AdminPageHeaderSkeletonProps) {
  const section = getAdminSection(sectionKey);
  const trail: BreadcrumbItem[] = [
    { label: "Admin", href: routes.admin() },
    { label: section.label, href: section.href },
    { label: "Loading" },
  ];
  return (
    <div className={cn(HEADER_CLASSES, className)}>
      <SheetRule items={trail} note={adminSheetNote(section)} />
      <div aria-hidden="true" className="flex flex-col gap-3">
        <Skeleton className="h-9 w-72 max-w-full lg:h-10" />
        {hasLead ? <Skeleton className="h-4 w-96 max-w-full" /> : null}
      </div>
    </div>
  );
}
