"use client";

import { Heart, Menu, Search, ShoppingBag } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";
import { selectCartItemCount, useCartStore } from "@/stores/cart-store";
import { useUiStore } from "@/stores/ui-store";
import { selectWishlistCount, useWishlistStore } from "@/stores/wishlist-store";

import { HEADER_ACTION_CLASSES } from "./header-styles";

/** Counts above 99 read as "99+" so the badge keeps its size. */
const MAX_SHOWN_COUNT = 99;

function CountBadge({ count, tone }: { count: number; tone: "accent" | "quiet" }) {
  if (count === 0) return null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute top-1 right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 type-figure text-[0.625rem] leading-none",
        tone === "accent" ? "bg-accent-fill text-on-accent" : "bg-fg text-ground",
      )}
    >
      {count > MAX_SHOWN_COUNT ? `${MAX_SHOWN_COUNT}+` : count}
    </span>
  );
}

function itemsPhrase(count: number, noun: string): string {
  return count === 0 ? noun : `${noun}, ${count} ${count === 1 ? "item" : "items"}`;
}

/** The menu button of phones and tablets: opens the navigation sheet. */
export function MobileMenuButton() {
  const openMobileNav = useUiStore((state) => state.openMobileNav);
  return (
    <button type="button" onClick={openMobileNav} className={cn(HEADER_ACTION_CLASSES, "-ml-2.5 lg:hidden")} aria-label="Open menu">
      <Menu {...ICON_PROPS} className="size-5" />
    </button>
  );
}

interface HeaderActionsProps {
  accountSlot: ReactNode;
}

/** Search, account, wishlist and cart, right-aligned. Counts come from the zustand mirrors. */
export function HeaderActions({ accountSlot }: HeaderActionsProps) {
  const openSearch = useUiStore((state) => state.openSearch);
  const openDrawer = useCartStore((state) => state.openDrawer);
  const cartCount = useCartStore(selectCartItemCount);
  const wishlistCount = useWishlistStore(selectWishlistCount);

  return (
    <div className="flex items-center justify-end gap-0.5 md:gap-1">
      <button type="button" onClick={openSearch} className={HEADER_ACTION_CLASSES} aria-label="Search">
        <Search {...ICON_PROPS} className="size-5" />
        <span aria-hidden="true" className="hidden text-small xl:inline">
          Search
        </span>
      </button>
      <span className="hidden md:contents">{accountSlot}</span>
      <Link
        href={routes.wishlist()}
        className={cn(HEADER_ACTION_CLASSES, "hidden sm:inline-flex")}
        aria-label={itemsPhrase(wishlistCount, "Wishlist")}
      >
        <Heart {...ICON_PROPS} className="size-5" />
        <CountBadge count={wishlistCount} tone="quiet" />
      </Link>
      <button
        type="button"
        onClick={() => openDrawer()}
        className={cn(HEADER_ACTION_CLASSES, "-mr-2.5")}
        aria-label={itemsPhrase(cartCount, "Cart")}
      >
        <ShoppingBag {...ICON_PROPS} className="size-5" />
        <CountBadge count={cartCount} tone="accent" />
      </button>
    </div>
  );
}
