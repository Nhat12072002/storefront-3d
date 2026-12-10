"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { HELP_LINKS, SHOP_SHORTCUTS } from "@/config/navigation";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

import { MenuLinkList, MenuProductTile, PanelLabel, indexLabel } from "./menu-parts";
import type { NavCategory } from "./navigation-types";

const HELP_LINKS_SHOWN = 3;
const TILE_SIZES = "(min-width: 1536px) 12rem, 13vw";

interface ShopPanelProps {
  categories: NavCategory[];
  isDeferred: boolean;
}

/**
 * Shop panel: the categories as a numbered index on the left; hovering or focusing one shows its
 * best sellers in the middle; shortcuts and help on the right.
 */
export function ShopPanel({ categories, isDeferred }: ShopPanelProps) {
  const [activeSlug, setActiveSlug] = useState(categories[0]?.slug ?? null);
  const active = categories.find((category) => category.slug === activeSlug) ?? categories[0];

  return (
    <div className="grid grid-cols-12 gap-x-gutter">
      <div className="col-span-4 flex flex-col gap-5">
        <PanelLabel>Categories</PanelLabel>
        <ul className="flex flex-col">
          {categories.map((category, index) => {
            const isActive = category.slug === active?.slug;
            return (
              <li key={category.slug}>
                <Link
                  href={routes.category(category.slug)}
                  data-active={isActive}
                  onPointerEnter={() => setActiveSlug(category.slug)}
                  onFocus={() => setActiveSlug(category.slug)}
                  className="group/cat flex min-h-12 items-baseline gap-4 py-1.5 text-fg-muted transition-colors duration-base data-[active=true]:text-fg"
                >
                  <span className="w-5 type-label text-accent opacity-0 transition-opacity duration-base group-data-[active=true]/cat:opacity-100">
                    {indexLabel(index)}
                  </span>
                  <span className="text-title font-light tracking-[-0.025em]">{category.name}</span>
                  <span className="type-figure text-caption text-fg-muted">{category.productCount}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="col-span-5 col-start-5 flex flex-col gap-5">
        <PanelLabel>{active ? `Best sellers in ${active.name}` : "Best sellers"}</PanelLabel>
        {active ? (
          <div key={active.slug} className="flex flex-col gap-6 animate-fade">
            <ul className="grid grid-cols-3 gap-gutter">
              {active.products.map((product) => (
                <li key={product.id}>
                  <MenuProductTile product={product} sizes={TILE_SIZES} isDeferred={isDeferred} />
                </li>
              ))}
            </ul>
            <div className="flex items-end justify-between gap-8 border-t border-line pt-5">
              <p className="max-w-[46ch] text-small text-fg-muted">{active.description}</p>
              <Link
                href={routes.category(active.slug)}
                className={cn(
                  "group/all inline-flex min-h-11 shrink-0 items-center gap-2 text-small font-medium text-accent",
                )}
              >
                All {active.name.toLowerCase()}
                <ArrowRight
                  {...ICON_PROPS}
                  className="size-4 transition-transform duration-base group-hover/all:translate-x-0.5"
                />
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      <div className="col-span-3 col-start-10 flex flex-col gap-10">
        <div className="flex flex-col gap-3">
          <PanelLabel>Browse</PanelLabel>
          <MenuLinkList links={SHOP_SHORTCUTS} />
        </div>
        <div className="flex flex-col gap-3">
          <PanelLabel>Help</PanelLabel>
          <MenuLinkList links={HELP_LINKS.slice(0, HELP_LINKS_SHOWN)} />
        </div>
      </div>
    </div>
  );
}
