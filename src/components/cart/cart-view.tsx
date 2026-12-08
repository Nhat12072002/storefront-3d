"use client";

import { ArrowRight, Lock } from "lucide-react";

import { CartLine } from "@/components/layout/cart-line";
import { FreeShippingMeter } from "@/components/layout/free-shipping-meter";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { formatMoney } from "@/lib/money";
import { padFigure } from "@/lib/utils";
import { useCartStore } from "@/stores/cart-store";
import type { CartDTO } from "@/types/cart";

import { CouponForm } from "./coupon-form";

const HEADING_ID = "cart-title";

function SummaryRow({ term, value, isMuted = false }: { term: string; value: string; isMuted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-small text-fg-muted">{term}</dt>
      <dd className={isMuted ? "text-small text-fg-muted" : "type-figure text-small"}>{value}</dd>
    </div>
  );
}

/** The totals on a surface panel: what is known now, and what checkout will work out. */
function CartSummary({ cart }: { cart: CartDTO }) {
  const { totals, coupon } = cart;
  const hasDiscount = totals.discountTotal > 0;

  return (
    <aside aria-label="Order summary" className="flex flex-col gap-6 rounded-xs ground-surface p-6 md:p-8">
      {totals.freeShippingRemaining !== null ? <FreeShippingMeter remaining={totals.freeShippingRemaining} /> : null}
      <CouponForm coupon={coupon} />
      <dl className="flex flex-col border-t border-line pt-3">
        <SummaryRow term="Subtotal" value={formatMoney(totals.subtotal)} />
        {hasDiscount ? (
          <SummaryRow term={coupon ? `Discount (${coupon.code})` : "Discount"} value={`−${formatMoney(totals.discountTotal)}`} />
        ) : null}
        <SummaryRow
          term="Shipping"
          value={totals.shippingTotal === null ? "At checkout" : totals.shippingTotal === 0 ? "Free" : formatMoney(totals.shippingTotal)}
          isMuted={totals.shippingTotal === null}
        />
        <SummaryRow
          term="Tax"
          value={totals.taxTotal === null ? "At checkout" : formatMoney(totals.taxTotal)}
          isMuted={totals.taxTotal === null}
        />
        <div className="mt-3 flex items-baseline justify-between gap-4 border-t border-line pt-4">
          <dt className="text-body">{totals.shippingTotal === null ? "Estimated total" : "Total"}</dt>
          <dd className="text-title-sm type-figure">{formatMoney(totals.grandTotal)}</dd>
        </div>
      </dl>
      <ButtonLink
        href={routes.checkout()}
        size="lg"
        className="w-full"
        iconEnd={<ArrowRight {...ICON_PROPS} className="size-4" />}
      >
        Check out
      </ButtonLink>
      <p className="flex items-start gap-2 text-small text-fg-muted">
        <Lock {...ICON_PROPS} className="mt-0.5 size-3.5 shrink-0" />
        {STORE.demoNotice}
      </p>
    </aside>
  );
}

function CartSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-4 gap-x-gutter gap-y-12 md:grid-cols-8 lg:grid-cols-12">
      <div className="col-span-4 flex flex-col gap-6 md:col-span-8 lg:col-span-7">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="flex gap-5 border-b border-line pb-6">
            <Skeleton className="size-24" />
            <div className="flex flex-1 flex-col gap-3">
              <Skeleton className="h-3 w-1/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-10 w-32" />
            </div>
          </div>
        ))}
      </div>
      <Skeleton className="col-span-4 h-96 md:col-span-8 lg:col-span-4 lg:col-start-9" />
    </div>
  );
}

function EmptyCart() {
  return (
    <div className="flex flex-col items-start gap-6 border-t border-line py-16 md:py-24">
      <p className="type-label text-fg-muted">
        <span className="type-figure text-fg">00</span> items
      </p>
      <p className="max-w-[18ch] text-display">Nothing on the bench yet.</p>
      <p className="max-w-[44ch] text-lead text-fg-muted">
        Everything in the range has been measured and lived with in the studio. Start with what most people choose.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-6">
        <ButtonLink href={`${routes.shop()}?sort=best-selling`} size="lg">
          Shop best sellers
        </ButtonLink>
        <TextLink href={routes.shop()} variant="standalone">
          See the whole range
        </TextLink>
      </div>
    </div>
  );
}

/**
 * The cart page body: the lines on the left with their steppers, the summary panel on the right
 * (sticky on wide screens). Reads the cart mirror the layout hydrates, so it shares every change
 * with the drawer.
 */
export function CartView() {
  const cart = useCartStore((state) => state.cart);
  if (!cart) return <CartSkeleton />;

  const count = cart.totals.itemCount;
  return (
    <>
      <h1 id={HEADING_ID} className="flex items-baseline gap-4 text-display">
        Cart
        <span className="type-label text-fg-muted">
          <span className="type-figure text-fg">{padFigure(count)}</span> {count === 1 ? "item" : "items"}
        </span>
      </h1>
      {cart.lines.length === 0 ? (
        <EmptyCart />
      ) : (
        <div className="mt-10 grid grid-cols-4 gap-x-gutter gap-y-12 md:mt-14 md:grid-cols-8 lg:grid-cols-12">
          <ul aria-labelledby={HEADING_ID} className="col-span-4 flex flex-col border-t border-line md:col-span-8 lg:col-span-7">
            {cart.lines.map((line) => (
              <CartLine key={line.id} line={line} />
            ))}
          </ul>
          <div className="col-span-4 md:col-span-6 lg:sticky lg:top-28 lg:col-span-4 lg:col-start-9 lg:self-start">
            <CartSummary cart={cart} />
          </div>
        </div>
      )}
    </>
  );
}
