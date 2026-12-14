import Link from "next/link";

import { OrderItemThumb, OrderTotals } from "@/components/orders";
import { routes } from "@/config/routes";
import { formatMoney } from "@/lib/money";
import type { OrderDetailDTO } from "@/types/order";

/** The cut-out tile, in CSS pixels: size-14 on phones, size-16 from sm. */
const THUMB_SIZES = "(min-width: 640px) 64px, 56px";

const PRODUCT_LINK_CLASSES =
  "text-small font-medium text-fg underline decoration-transparent underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current";

export interface OrderSheetItemsProps {
  order: OrderDetailDTO;
  /** Admin product id by order line id, for the lines whose product still exists. */
  productIds: Readonly<Record<string, string>>;
  /** The role may open products (products.view): without it, names stay plain text. */
  canOpenProducts: boolean;
}

/**
 * What the order holds, as it was sold: each line's cut-out, name, variant and SKU, quantity and
 * prices from the order's own snapshot (the catalogue may have changed since). A name opens the
 * product in the admin while the product exists and the role may open it. The order's ledger follows.
 */
export function OrderSheetItems({ order, productIds, canOpenProducts }: OrderSheetItemsProps) {
  const money = (cents: number) => formatMoney(cents, { currency: order.currency });
  return (
    <div className="flex flex-col gap-6">
      <ul className="divide-y divide-line border-b border-line">
        {order.items.map((item) => {
          const productId = canOpenProducts ? productIds[item.id] : undefined;
          return (
            <li
              key={item.id}
              className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 py-4 first:pt-0 sm:grid-cols-[4rem_minmax(0,1fr)_auto] sm:items-center sm:gap-x-5"
            >
              <span className="relative row-span-2 block aspect-square overflow-hidden rounded-xs bg-surface sm:row-span-1">
                <OrderItemThumb src={item.imageUrl} sizes={THUMB_SIZES} />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                {productId ? (
                  <Link href={routes.adminProduct(productId)} className={PRODUCT_LINK_CLASSES}>
                    {item.productName}
                  </Link>
                ) : (
                  <span className="text-small font-medium text-fg">{item.productName}</span>
                )}
                <span className="text-caption text-fg-muted">{item.variantName}</span>
                <span className="mt-1 type-label text-fg-muted">SKU {item.sku}</span>
              </div>
              <div className="flex items-baseline justify-between gap-4 sm:flex-col sm:items-end sm:gap-1">
                <span className="type-figure text-caption text-fg-muted">
                  {item.quantity} × {money(item.unitPrice)}
                </span>
                <span className="type-figure text-small text-fg">{money(item.lineTotal)}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <OrderTotals order={order} className="sm:ml-auto sm:w-full sm:max-w-sm" />
    </div>
  );
}
