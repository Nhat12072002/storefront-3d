"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Drawer } from "@/components/ui/drawer";
import { ICON_PROPS } from "@/components/ui/icon";
import { ACCOUNT_LINKS, HELP_LINKS, SHOP_SHORTCUTS, STUDIO_LINKS } from "@/config/navigation";
import { routes } from "@/config/routes";
import { useUiStore } from "@/stores/ui-store";

import { MenuLinkList, PanelLabel, indexLabel } from "./menu-parts";
import type { NavigationData } from "./navigation-types";
import { CutoutTile } from "./shell-image";

/** Studio links, then the help links that are not already among them (both list the contact page). */
const STUDIO_AND_HELP_LINKS = [
  ...STUDIO_LINKS,
  ...HELP_LINKS.filter((link) => !STUDIO_LINKS.some((studio) => studio.href === link.href)),
];

export interface MobileNavProps {
  navigation: NavigationData;
  /**
   * Under the account links: the way into the admin, streamed by the layout inside <Suspense> (it
   * reads the session) and empty for everyone but administrators.
   */
  adminLinkSlot?: ReactNode;
}

/**
 * The navigation sheet of phones and tablets: categories first, large, with a cut-out each; then the
 * shortcuts, collections, account and help. Opens from the left; closes on navigation.
 */
export function MobileNav({ navigation, adminLinkSlot }: MobileNavProps) {
  const isOpen = useUiStore((state) => state.isMobileNavOpen);
  const closeMobileNav = useUiStore((state) => state.closeMobileNav);
  const openSearch = useUiStore((state) => state.openSearch);

  return (
    <Drawer
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) closeMobileNav();
      }}
      side="left"
      title="Menu"
      footer={
        <button
          type="button"
          onClick={openSearch}
          className="flex min-h-12 w-full items-center gap-3 border-b border-line-strong text-left text-fg-muted"
        >
          <Search {...ICON_PROPS} className="size-5" />
          Search the store
        </button>
      }
    >
      <nav aria-label="Mobile" className="flex flex-col gap-10">
        <div className="flex flex-col gap-3">
          <PanelLabel>Shop</PanelLabel>
          <ul className="flex flex-col">
            {navigation.categories.map((category, index) => (
              <li key={category.slug}>
                <Link
                  href={routes.category(category.slug)}
                  onClick={closeMobileNav}
                  className="grid min-h-16 grid-cols-[3.5rem_1fr_auto] items-center gap-4 border-b border-line py-2"
                >
                  <CutoutTile image={category.products[0]?.image ?? null} sizes="3.5rem" isDeferred={!isOpen} />
                  <span className="text-title-sm font-light">{category.name}</span>
                  <span className="type-label text-fg-muted">{indexLabel(index)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <MenuLinkList links={SHOP_SHORTCUTS} />
        </div>

        {navigation.collections.length > 0 ? (
          <div className="flex flex-col gap-3">
            <PanelLabel>Collections</PanelLabel>
            <MenuLinkList
              links={navigation.collections.map((collection) => ({
                label: collection.name,
                href: routes.collection(collection.slug),
              }))}
            />
          </div>
        ) : null}

        <div className="flex flex-col gap-3">
          <PanelLabel>Your account</PanelLabel>
          <div>
            <MenuLinkList links={ACCOUNT_LINKS} />
            {adminLinkSlot}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <PanelLabel>Studio and help</PanelLabel>
          <MenuLinkList links={STUDIO_AND_HELP_LINKS} />
        </div>
      </nav>
    </Drawer>
  );
}
