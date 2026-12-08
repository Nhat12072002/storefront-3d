/**
 * Order, payment and checkout DTOs. Money is integer cents; dates are ISO-8601 strings.
 */
import type {
  FulfillmentStatus,
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
} from "@/generated/prisma/enums";
import type { Money } from "@/lib/money";

import type { AddressDTO } from "./account";
import type { CartDTO, CartQuoteDTO } from "./cart";

/** Address snapshot stored on an order (also the shape checkout forms submit). */
export interface AddressSnapshot {
  firstName: string;
  lastName: string;
  company?: string | null;
  line1: string;
  line2?: string | null;
  city: string;
  region?: string | null;
  postalCode: string;
  /** ISO 3166-1 alpha-2, uppercase. */
  country: string;
  phone?: string | null;
}

export interface OrderItemDTO {
  id: string;
  productSlug: string;
  productName: string;
  variantName: string;
  sku: string;
  imageUrl: string | null;
  unitPrice: Money;
  quantity: number;
  lineTotal: Money;
}

export interface OrderEventDTO {
  id: string;
  type: string;
  message: string;
  createdAt: string;
}

export interface PaymentDTO {
  id: string;
  provider: PaymentProvider;
  status: PaymentStatus;
  amount: Money;
  currency: string;
  method: string | null;
  createdAt: string;
}

/** Row in order history / admin order tables. */
export interface OrderSummaryDTO {
  id: string;
  number: string;
  email: string;
  customerName: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  itemCount: number;
  grandTotal: Money;
  currency: string;
  placedAt: string;
  /** First item image, for compact lists. */
  thumbnailUrl: string | null;
}

export interface OrderDetailDTO extends OrderSummaryDTO {
  userId: string | null;
  phone: string | null;
  subtotal: Money;
  discountTotal: Money;
  shippingTotal: Money;
  taxTotal: Money;
  couponCode: string | null;
  shippingMethodName: string;
  shippingAddress: AddressSnapshot;
  billingAddress: AddressSnapshot;
  customerNote: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  paidAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  items: OrderItemDTO[];
  payments: PaymentDTO[];
  events: OrderEventDTO[];
  /** True when the order was paid through the demo provider (no money moved). */
  isDemoPayment: boolean;
}

/** Steps shown in the order-tracking timeline, derived from status + fulfillment. */
export interface TrackingStepDTO {
  key: "placed" | "paid" | "packed" | "shipped" | "out_for_delivery" | "delivered";
  label: string;
  state: "done" | "current" | "upcoming";
  at: string | null;
}

export interface OrderTrackingDTO {
  order: OrderDetailDTO;
  steps: TrackingStepDTO[];
  /** e.g. "Estimated delivery 12–15 Dec" or null once delivered/cancelled. */
  etaLabel: string | null;
}

/** Which payment path checkout will use, decided on the server from environment configuration. */
export interface PaymentModeDTO {
  provider: PaymentProvider;
  /** True when Stripe keys are test keys or the demo provider is active. */
  isTestMode: boolean;
  /** Short label for the payment step, e.g. "Demo payment — no card is charged". */
  label: string;
  description: string;
}

/** Outcome of placing an order. */
export type PlaceOrderOutcome =
  /** Demo provider: the order is confirmed immediately. */
  | { kind: "confirmed"; orderNumber: string; confirmationPath: string }
  /** Hosted payment page (Stripe Checkout): the browser must navigate to `redirectUrl`. */
  | { kind: "redirect"; orderNumber: string; redirectUrl: string };

/** One page of the signed-in customer's order history, newest first. */
export interface OrderHistoryDTO {
  items: OrderSummaryDTO[];
  total: number;
  /** 1-based; a page past the end is clamped to the last page. */
  page: number;
  pageSize: number;
  pageCount: number;
}

/** Contact details of the signed-in customer, used to prefill checkout. */
export interface CheckoutCustomerDTO {
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
}

/** Everything the checkout page needs, read per request (render it inside `<Suspense>`). */
export interface CheckoutContextDTO {
  cart: CartDTO;
  /**
   * Shipping options and totals for the destination known so far: the last estimate the visitor
   * chose, else the customer's default shipping address, else none (methods empty, totals without
   * shipping and tax). Update it with `setCartQuoteAction` when the address form changes.
   */
  quote: CartQuoteDTO;
  /** null for guest checkout. */
  customer: CheckoutCustomerDTO | null;
  /** Saved addresses of the signed-in customer, default shipping address first; empty for guests. */
  addresses: AddressDTO[];
  paymentMode: PaymentModeDTO;
  /** False when the order cannot be placed as the cart stands (empty, or lines sold out or unavailable). */
  canPlaceOrder: boolean;
  /** Why `canPlaceOrder` is false, in one sentence; null when it is true. */
  blockingReason: string | null;
}
