"use client";

import { ArrowRight } from "lucide-react";

import { ButtonLink } from "@/components/ui/button-link";
import { Drawer } from "@/components/ui/drawer";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { formatMoney } from "@/lib/money";
import { useCartStore } from "@/stores/cart-store";
import type { CartDTO } from "@/types/cart";

import { CartLine } from "./cart-line";
import { FreeShippingMeter } from "./free-shipping-meter";

function countLabel(count: number): string {
  return count === 1 ? "1 item" : `${count} items`;
}

function EmptyCart() {
  return (
    <div className="flex h-full flex-col justify-between gap-10 pt-6">
      <div className="flex flex-col gap-4">
        <p className="text-title font-light">Your cart is empty.</p>
        <p className="max-w-[32ch] text-small text-fg-muted">
          Everything in the shop was chosen and tested in our listening room. Start with a category.
        </p>
      </div>
      <div className="flex flex-col gap-1 border-t border-line pt-4">
        <TextLink href={routes.shop()} variant="standalone">
          Browse the shop
        </TextLink>
        <TextLink href={`${routes.category("headphones")}`} variant="quiet">
          Headphones
        </TextLink>
        <TextLink href={`${routes.category("speakers")}`} variant="quiet">
          Speakers
        </TextLink>
      </div>
    </div>
  );
}

function CartFooter({ cart }: { cart: CartDTO }) {
  const { totals, coupon } = cart;
  return (
    <div className="flex flex-col gap-5">
      <FreeShippingMeter remaining={totals.freeShippingRemaining} />
      <dl className="flex flex-col gap-1.5 text-small">
        {totals.discountTotal > 0 ? (
          <div className="flex justify-between gap-4 text-fg-muted">
            <dt>Discount{coupon ? ` (${coupon.code})` : ""}</dt>
            <dd className="type-figure">−{formatMoney(totals.discountTotal)}</dd>
          </div>
        ) : null}
        <div className="flex items-baseline justify-between gap-4">
          <dt className="font-medium">Subtotal</dt>
          <dd className="type-figure text-title-sm">{formatMoney(totals.subtotal - totals.discountTotal)}</dd>
        </div>
        <p className="text-caption text-fg-muted">Shipping and tax are worked out at checkout.</p>
      </dl>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <ButtonLink href={routes.checkout()} size="md" iconEnd={<ArrowRight {...ICON_PROPS} className="size-4" />}>
          Check out
        </ButtonLink>
        <ButtonLink href={routes.cart()} variant="secondary" size="md">
          View cart
        </ButtonLink>
      </div>
    </div>
  );
}

/**
 * The cart drawer: opens from the right after an add (with the new line marked) or from the header.
 * The lines and totals are the server's cart, mirrored in the cart store.
 */
export function CartDrawer() {
  const isOpen = useCartStore((state) => state.isDrawerOpen);
  const cart = useCartStore((state) => state.cart);
  const lastAddedLineId = useCartStore((state) => state.lastAddedLineId);
  const closeDrawer = useCartStore((state) => state.closeDrawer);
  const lines = cart?.lines ?? [];
  const hasLines = lines.length > 0;

  return (
    <Drawer
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) closeDrawer();
      }}
      title={
        <span className="flex items-baseline gap-3">
          Cart
          {cart && hasLines ? (
            <span className="type-label text-fg-muted">{countLabel(cart.totals.itemCount)}</span>
          ) : null}
        </span>
      }
      footer={cart && hasLines ? <CartFooter cart={cart} /> : undefined}
    >
      {cart?.couponNotice ? <p className="mb-2 text-caption text-warning">{cart.couponNotice}</p> : null}
      {hasLines ? (
        <ul className="-my-5 divide-y divide-line">
          {lines.map((line) => (
            <li key={line.id}>
              <CartLine line={line} isHighlighted={line.id === lastAddedLineId} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyCart />
      )}
    </Drawer>
  );
}
