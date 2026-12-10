import Link from "next/link";

import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { OrderItemDTO } from "@/types/order";

import { OrderItemThumb } from "./order-item-thumb";

/** Thumbnail tile widths in CSS pixels (phones, md and up): the `sizes` hint follows them. */
const THUMB_SIZES = "(min-width: 768px) 96px, 72px";

const TILE_GROUNDS = {
  stone: "bg-stone",
  surface: "bg-surface",
} as const;

export interface OrderItemsListProps {
  items: readonly OrderItemDTO[];
  /** ISO 4217 code of the order (`OrderSummaryDTO.currency`). */
  currency?: string;
  /**
   * Ground of the picture tiles: the opposite of the section's ground, so cut-outs sit on a tile
   * (surface on a stone page, stone on a surface panel).
   */
  tileGround?: keyof typeof TILE_GROUNDS;
  className?: string;
}

/**
 * The lines of an order: product cut-out on a ground tile, name (linked to the product), colour or
 * size, SKU, quantity × unit price and the line total in mono figures. Hairlines between lines.
 */
export function OrderItemsList({ items, currency = STORE.currency, tileGround = "surface", className }: OrderItemsListProps) {
  return (
    <ul className={cn("border-t border-line", className)}>
      {items.map((item) => (
        <li
          key={item.id}
          className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 border-b border-line py-4 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto] md:grid-cols-[6rem_minmax(0,1fr)_auto] md:gap-x-6 md:py-5"
        >
          <Link
            href={routes.product(item.productSlug)}
            tabIndex={-1}
            aria-hidden="true"
            className={cn(
              "relative row-span-2 block aspect-square overflow-hidden rounded-xs transition-opacity duration-base hover:opacity-85 sm:row-span-1",
              TILE_GROUNDS[tileGround],
            )}
          >
            <OrderItemThumb src={item.imageUrl} sizes={THUMB_SIZES} />
          </Link>
          <div className="flex min-w-0 flex-col gap-1 self-center">
            <Link
              href={routes.product(item.productSlug)}
              className="text-body font-medium text-fg underline decoration-transparent underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current"
            >
              {item.productName}
            </Link>
            <span className="text-small text-fg-muted">{item.variantName}</span>
            <span className="mt-1 type-label text-fg-muted">SKU {item.sku}</span>
          </div>
          <div className="flex items-baseline justify-between gap-4 sm:flex-col sm:items-end sm:justify-center sm:gap-1">
            <span className="type-figure text-caption text-fg-muted">
              {item.quantity} × {formatMoney(item.unitPrice, { currency })}
            </span>
            <span className="type-figure text-small text-fg">{formatMoney(item.lineTotal, { currency })}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
