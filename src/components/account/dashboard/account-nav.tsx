"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type RefObject } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { cn, padFigure } from "@/lib/utils";

import { ACCOUNT_NAV_ITEMS, matchNavItem, type NavMatch } from "./account-nav-items";
import { SignOutButton } from "./sign-out-button";

/** Room kept beside the active tab when the phone row scrolls it into view, in CSS pixels. */
const ACTIVE_TAB_INSET_PX = 20;

const ARIA_CURRENT: Record<Exclude<NavMatch, null>, "page" | "true"> = { page: "page", section: "true" };

/**
 * Phones: one row of tabs under a hairline that scrolls sideways, bleeding to the screen edges, the
 * active tab underlined in blueprint. From lg: a numbered column like the index of a drawing set,
 * the active page's rule drawn in blueprint and its number inked.
 */
const LINK_CLASSES = cn(
  "group/nav relative flex min-h-11 items-center gap-4 text-small font-medium whitespace-nowrap text-fg-muted transition-colors duration-base hover:text-fg data-active:text-fg",
  "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-accent-line after:transition-transform after:duration-slow after:ease-out data-active:after:scale-x-100",
  "lg:min-h-13 lg:border-b lg:border-line lg:text-body lg:after:-bottom-px lg:after:h-px",
);

interface AccountNavListProps {
  /** The current path, or null while it is not known (the fallback in the static shell). */
  pathname: string | null;
  listRef?: RefObject<HTMLUListElement | null>;
}

/** The account's links and the sign-out button. Without a path no link is marked active. */
export function AccountNavList({ pathname, listRef }: AccountNavListProps) {
  return (
    <nav aria-label="Account" className="border-b border-line lg:border-b-0">
      <ul
        ref={listRef}
        className="-mx-margin flex gap-7 overflow-x-auto px-margin [scrollbar-width:none] lg:mx-0 lg:flex-col lg:gap-0 lg:overflow-visible lg:border-t lg:border-line lg:px-0"
      >
        {ACCOUNT_NAV_ITEMS.map((item, index) => {
          const match = pathname ? matchNavItem(item.href, pathname) : null;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={match ? ARIA_CURRENT[match] : undefined}
                data-active={match ? "" : undefined}
                className={LINK_CLASSES}
              >
                <span className="hidden type-label type-figure transition-colors duration-slow group-data-active/nav:text-accent lg:inline">
                  {padFigure(index + 1)}
                </span>
                <span>{item.label}</span>
                <ArrowRight
                  {...ICON_PROPS}
                  className="ml-auto hidden size-4 -translate-x-1 opacity-0 transition-[opacity,translate] duration-base ease-out group-hover/nav:translate-x-0 group-hover/nav:opacity-100 lg:block"
                />
              </Link>
            </li>
          );
        })}
        <li className="shrink-0 lg:mt-6">
          <SignOutButton />
        </li>
      </ul>
    </nav>
  );
}

/**
 * Keeps the active tab in view when the phone row is wider than the screen: the row scrolls only
 * when the tab is cut off, and only as far as it takes to show it whole.
 */
function useActiveTabInView(listRef: RefObject<HTMLUListElement | null>, pathname: string): void {
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>("[data-active]");
    if (!list || !active || list.scrollWidth <= list.clientWidth) return;
    const row = list.getBoundingClientRect();
    const tab = active.getBoundingClientRect();
    const cutOnLeft = row.left + ACTIVE_TAB_INSET_PX - tab.left;
    const cutOnRight = tab.right - (row.right - ACTIVE_TAB_INSET_PX);
    if (cutOnLeft > 0) list.scrollLeft -= cutOnLeft;
    else if (cutOnRight > 0) list.scrollLeft += cutOnRight;
  }, [listRef, pathname]);
}

/** The account navigation, marked from the current path. Render it inside <Suspense>. */
export function AccountNav() {
  const pathname = usePathname();
  const listRef = useRef<HTMLUListElement>(null);
  useActiveTabInView(listRef, pathname);
  return <AccountNavList pathname={pathname} listRef={listRef} />;
}
