import "server-only";

import { io } from "next/cache";

import { isOrderNumber, normalizeOrderNumber } from "@/domain/orders";
import { getCurrentUser } from "@/lib/auth";
import { getPaymentMode } from "@/lib/payments";
import { quoteRequestSchema } from "@/lib/validation/cart";
import { loadVisitorCartView, readQuoteSelection, type CartView, type QuoteSelection } from "@/server/cart";
import { loadOrderTracking } from "@/server/orders";
import type { AddressDTO } from "@/types/account";
import type { CheckoutContextDTO, OrderTrackingDTO } from "@/types/order";

import { isRememberedOrder } from "./confirmation";
import { findCheckoutCustomer, listCustomerAddresses } from "./customer";

const EMPTY_CART_REASON = "Your cart is empty. Add something before you check out.";

/** The estimate the visitor chose, else their default shipping address, else no destination yet. */
async function initialSelection(addresses: readonly AddressDTO[]): Promise<QuoteSelection> {
  const stored = await readQuoteSelection();
  const address = addresses.find((candidate) => candidate.isDefaultShipping) ?? addresses[0];
  if (stored.destination || !address) return stored;
  const parsed = quoteRequestSchema.safeParse({
    destination: { country: address.country, region: address.region, postalCode: address.postalCode },
  });
  return parsed.success ? parsed.data : stored;
}

function findBlockingReason(view: CartView): string | null {
  if (view.lines.length === 0) return EMPTY_CART_REASON;
  const blocked = view.lines.find((line) => !line.isPurchasable);
  return blocked ? (blocked.dto.issueMessage ?? EMPTY_CART_REASON) : null;
}

/**
 * Everything the checkout page needs: the priced cart and quote, the customer's contact details and
 * saved addresses (empty for guests), the payment mode and whether the order can be placed.
 * Request-time, never cached: render it inside `<Suspense>`.
 */
export async function getCheckoutContext(): Promise<CheckoutContextDTO> {
  await io();
  const user = await getCurrentUser();
  const [customer, addresses] = await Promise.all([
    user ? findCheckoutCustomer(user.id) : null,
    user ? listCustomerAddresses(user.id) : [],
  ]);
  const view = await loadVisitorCartView({ user, selection: await initialSelection(addresses) });
  const blockingReason = findBlockingReason(view);
  return {
    cart: view.cart,
    quote: view.quote,
    customer,
    addresses,
    paymentMode: getPaymentMode(),
    canPlaceOrder: blockingReason === null,
    blockingReason,
  };
}

/**
 * The order shown on the confirmation page (`routes.checkoutSuccess`), with its live status: PENDING
 * until a hosted payment is confirmed. Only for the signed-in customer who owns it, or, for a guest
 * order, the browser that placed it (signed confirmation cookie); null otherwise, so the page can
 * answer notFound(). The cookie never opens an account's order, which needs its session: signing
 * out, here or from another device, closes it even where the cookie is left.
 * Request-time: render it inside `<Suspense>`.
 */
export async function getPlacedOrder(orderNumber: string): Promise<OrderTrackingDTO | null> {
  await io();
  const number = normalizeOrderNumber(orderNumber);
  if (!isOrderNumber(number)) return null;
  const [user, isRemembered] = await Promise.all([getCurrentUser(), isRememberedOrder(number)]);
  const tracking = await loadOrderTracking({ number }, "customer");
  if (!tracking) return null;
  const isOwner = user !== null && tracking.order.userId === user.id;
  const isGuestOrder = tracking.order.userId === null;
  return isOwner || (isRemembered && isGuestOrder) ? tracking : null;
}
