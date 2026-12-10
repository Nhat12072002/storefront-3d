"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";

import { Wordmark } from "@/components/ui/wordmark";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { cn } from "@/lib/utils";

import { HeaderActions, MobileMenuButton } from "./header-actions";
import { MegaMenu } from "./mega-menu";
import type { NavigationData } from "./navigation-types";
import { PrimaryNav } from "./primary-nav";
import { useShellStore } from "./shell-store";
import { useHeaderScroll } from "./use-header-scroll";
import { useMegaMenu } from "./use-mega-menu";

export interface SiteHeaderProps {
  navigation: NavigationData;
  /** The account action, streamed by the layout inside <Suspense> (it reads the session). */
  accountSlot: ReactNode;
}

/**
 * The sticky header: nav on the left, the wordmark centred, actions on the right. It draws its
 * hairline once the page scrolls, slides away while the reader scrolls down and returns on the way
 * up. The mega menu hangs from its lower edge; a scrim dims the page while a panel is open.
 */
export function SiteHeader({ navigation, accountSlot }: SiteHeaderProps) {
  const headerRef = useRef<HTMLElement>(null);
  const { isScrolled, isHidden } = useHeaderScroll();
  const openMenu = useShellStore((state) => state.openMenu);
  const closeMenu = useShellStore((state) => state.closeMenu);
  const { hoverOpen, cancelHoverOpen, keepOpen, hoverClose } = useMegaMenu(headerRef);
  const isMenuOpen = openMenu !== null;

  return (
    <>
      <header
        ref={headerRef}
        data-hidden={isHidden && !isMenuOpen}
        data-season-anchor=""
        style={{ viewTransitionName: "site-header" }}
        className="sticky top-0 z-sticky transition-transform duration-slow ease-in-out data-[hidden=true]:-translate-y-full"
        onPointerEnter={keepOpen}
        onPointerLeave={hoverClose}
      >
        <div
          className={cn(
            "ground-stone border-b transition-colors duration-base",
            isScrolled || isMenuOpen ? "border-line" : "border-transparent",
          )}
        >
          <div className="mx-auto grid h-header w-full max-w-page grid-cols-[1fr_auto_1fr] items-center gap-4 px-margin">
            <div className="flex items-center">
              <MobileMenuButton />
              <div className="hidden lg:block">
                <PrimaryNav onHoverOpen={hoverOpen} onHoverCancel={cancelHoverOpen} />
              </div>
            </div>
            <Link
              href={routes.home()}
              aria-label={`${STORE.name}, home`}
              className="inline-flex min-h-11 items-center rounded-xs px-1"
            >
              <Wordmark className="text-title-sm" />
            </Link>
            <HeaderActions accountSlot={accountSlot} />
          </div>
        </div>
        <MegaMenu navigation={navigation} />
      </header>
      <div
        aria-hidden="true"
        data-open={isMenuOpen}
        onClick={closeMenu}
        className="pointer-events-none fixed inset-0 z-raised bg-scrim opacity-0 transition-opacity duration-slow ease-out data-[open=true]:pointer-events-auto data-[open=true]:opacity-100 max-lg:hidden"
      />
    </>
  );
}
