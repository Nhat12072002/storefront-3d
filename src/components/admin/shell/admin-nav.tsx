"use client";

import Link from "next/link";

import { cn } from "@/lib/utils";

import { ADMIN_SECTIONS, matchAdminSection, type AdminNavMatch, type AdminSectionKey } from "./admin-sections";

/** A count beside a section: work waiting there. */
export interface AdminNavBadge {
  value: number;
  /** Read after the section's name: "3 to fulfil" makes the link "Orders, 3 to fulfil". */
  spoken: string;
}

export type AdminNavBadges = Partial<Record<AdminSectionKey, AdminNavBadge>>;

const ARIA_CURRENT: Record<Exclude<AdminNavMatch, null>, "page" | "true"> = { page: "page", section: "true" };

/** Counts above this print as "99+" so the chip keeps its width. */
const MAX_BADGE_VALUE = 99;

/**
 * One line of the index: the sheet number, the name, and a count chip when work is waiting. The
 * active line draws a blueprint rule down its left edge and inks its number. The focus ring sits
 * inside the line, so the scrolling column never clips it.
 */
const LINK_CLASSES = cn(
  "group/nav relative grid min-h-11 grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-2 pr-4 pl-5 text-small text-fg-muted transition-colors duration-base focus-visible:-outline-offset-2",
  "hover:bg-fg/6 hover:text-fg data-active:text-fg",
  "before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:origin-top before:scale-y-0 before:bg-accent-line before:transition-transform before:duration-slow before:ease-out data-active:before:scale-y-100",
);

function badgeLabel(value: number): string {
  return value > MAX_BADGE_VALUE ? `${MAX_BADGE_VALUE}+` : String(value).padStart(2, "0");
}

export interface AdminNavListProps {
  /** The current path, or null while it is not known (nothing is marked). */
  pathname: string | null;
  /** The sections the signed-in role may open (visibleAdminSections): only these are listed. */
  sections: readonly AdminSectionKey[];
  badges?: AdminNavBadges;
  /** Called when a link is followed: the drawer closes. */
  onNavigate?: () => void;
  className?: string;
}

/**
 * The numbered sections of the admin the role may open, marked from the path, with their
 * waiting-work counts. A section keeps its own number wherever it is listed ("06 Customers" after
 * "02 Orders"), so a number means one sheet for everyone and the page headers agree with the index.
 */
export function AdminNavList({ pathname, sections, badges, onNavigate, className }: AdminNavListProps) {
  const listed = ADMIN_SECTIONS.filter((section) => sections.includes(section.key));
  return (
    <ul className={cn("flex flex-col", className)}>
      {listed.map((section) => {
        const match = pathname ? matchAdminSection(section, pathname) : null;
        const badge = badges?.[section.key];
        const hasBadge = badge !== undefined && badge.value > 0;
        return (
          <li key={section.key}>
            <Link
              href={section.href}
              onClick={onNavigate}
              aria-current={match ? ARIA_CURRENT[match] : undefined}
              data-active={match ? "" : undefined}
              className={LINK_CLASSES}
            >
              <span
                aria-hidden="true"
                className="type-label type-figure text-fg-muted transition-colors duration-slow group-data-active/nav:text-accent"
              >
                {section.number}
              </span>
              <span className="truncate">
                {section.label}
                {hasBadge ? <span className="sr-only">, {badge.spoken}</span> : null}
              </span>
              {hasBadge ? (
                <span
                  aria-hidden="true"
                  className="inline-flex h-5 min-w-7 items-center justify-center rounded-xs bg-fg px-1.5 type-label type-figure text-ground"
                >
                  {badgeLabel(badge.value)}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
