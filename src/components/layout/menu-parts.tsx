"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { Price } from "@/components/ui/price";
import type { NavLink } from "@/config/navigation";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

import type { NavProduct } from "./navigation-types";
import { CutoutTile } from "./shell-image";

/** Mono heading of a menu column, with the hairline that runs to its right. */
export function PanelLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-center gap-3 type-label text-fg-muted", className)}>
      <span>{children}</span>
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
    </p>
  );
}

/** "From" when the variants of a product differ in price. */
export function priceLabelPrefix(product: Pick<NavProduct, "hasPriceRange">): string | undefined {
  return product.hasPriceRange ? "From" : undefined;
}

interface MenuProductTileProps {
  product: NavProduct;
  sizes: string;
  isDeferred: boolean;
  ground?: "surface" | "stone";
  onNavigate?: () => void;
}

/** A product of a menu: its cut-out on a tile, then name, maker and price under it. */
export function MenuProductTile({ product, sizes, isDeferred, ground = "surface", onNavigate }: MenuProductTileProps) {
  return (
    <Link href={routes.product(product.slug)} onClick={onNavigate} className="group/tile flex flex-col gap-3 rounded-xs">
      <CutoutTile
        image={product.angleImage}
        sizes={sizes}
        ground={ground}
        isDeferred={isDeferred}
        className="transition-[filter] duration-slow group-hover/tile:brightness-[1.03] [&_img]:transition-transform [&_img]:duration-slow [&_img]:ease-out group-hover/tile:[&_img]:scale-[1.04]"
      />
      <span className="flex flex-col gap-1">
        <span className="type-label text-fg-muted">{product.brandName}</span>
        <span className="text-small font-medium underline decoration-transparent underline-offset-4 transition-colors duration-base group-hover/tile:decoration-current">
          {product.name}
        </span>
        <Price amount={product.price} compareAt={product.compareAtPrice} prefix={priceLabelPrefix(product)} size="sm" />
      </span>
    </Link>
  );
}

/** A column of quiet links with an arrow that leans in on hover. */
export function MenuLinkList({ links, className }: { links: readonly NavLink[]; className?: string }) {
  return (
    <ul className={cn("flex flex-col", className)}>
      {links.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            className="group/link flex min-h-11 items-center justify-between gap-4 border-b border-line text-small text-fg transition-colors duration-base hover:text-accent"
          >
            {link.label}
            <ArrowUpRight
              {...ICON_PROPS}
              className="size-4 text-fg-muted transition-transform duration-base ease-out group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5 group-hover/link:text-accent"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Two-digit index of a numbered list ("01"). */
export function indexLabel(index: number): string {
  return String(index + 1).padStart(2, "0");
}
