/**
 * Order, OrderItem, OrderEvent and Payment rows, and the counters other tables take from the history:
 * units sold per product and redemptions per coupon.
 */
import { STORE } from "@/config/store";
import { hasShipped } from "@/domain/orders";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, PaymentProvider } from "@/generated/prisma/enums";
import { productImagePath } from "@/lib/product-images";
import type { AddressSnapshot } from "@/types/order";

import type { CouponCode } from "../../coupons";
import { seedId } from "../../support/ids";

import type { GeneratedOrder } from "./history";

/**
 * Payment.method and the providerRef prefix the demo provider writes: DEMO_PAYMENT_METHOD and
 * DEMO_REFERENCE_PREFIX in src/lib/payments/demo-provider.ts, which is server-only.
 */
const DEMO_PAYMENT_METHOD = "demo";
const DEMO_REFERENCE_PREFIX = "demo_";

export interface OrderTables {
  orders: Prisma.OrderCreateManyInput[];
  items: Prisma.OrderItemCreateManyInput[];
  events: Prisma.OrderEventCreateManyInput[];
  payments: Prisma.PaymentCreateManyInput[];
}

export function orderIdOf(order: Pick<GeneratedOrder, "number">): string {
  return seedId("order", order.number);
}

function addressJson(address: AddressSnapshot): Prisma.InputJsonObject {
  return {
    firstName: address.firstName,
    lastName: address.lastName,
    company: address.company ?? null,
    line1: address.line1,
    line2: address.line2 ?? null,
    city: address.city,
    region: address.region ?? null,
    postalCode: address.postalCode,
    country: address.country,
    phone: address.phone ?? null,
  };
}

function orderRow(order: GeneratedOrder): Prisma.OrderCreateManyInput {
  const { state } = order.lifecycle;
  return {
    id: orderIdOf(order),
    number: order.number,
    userId: order.customer.userId,
    email: order.customer.email,
    phone: order.shippingAddress.phone ?? order.customer.phone,
    status: state.status,
    paymentStatus: state.paymentStatus,
    fulfillmentStatus: state.fulfillmentStatus,
    currency: STORE.currency,
    ...order.totals,
    couponId: order.coupon?.id ?? null,
    couponCode: order.coupon?.seed.code ?? null,
    shippingMethodId: order.method.id,
    shippingMethodName: order.method.seed.name,
    shippingAddress: addressJson(order.shippingAddress),
    billingAddress: addressJson(order.billingAddress),
    customerNote: order.customerNote,
    carrier: order.shipment?.carrier ?? null,
    trackingNumber: order.shipment?.trackingNumber ?? null,
    placedAt: order.placedAt,
    paidAt: state.paidAt,
    shippedAt: state.shippedAt,
    deliveredAt: state.deliveredAt,
    cancelledAt: state.cancelledAt,
    createdAt: order.placedAt,
    updatedAt: order.lifecycle.lastChangeAt,
  };
}

function itemRows(order: GeneratedOrder): Prisma.OrderItemCreateManyInput[] {
  return order.lines.map(({ product, variant, quantity }, index) => ({
    id: seedId("order-item", `${order.number}:${index}`),
    orderId: orderIdOf(order),
    variantId: variant.id,
    productId: product.id,
    productSlug: product.seed.slug,
    productName: product.seed.name,
    variantName: variant.name,
    sku: variant.sku,
    imageUrl: productImagePath(product.seed.slug, variant.colorKey, "hero"),
    unitPrice: variant.unitPrice,
    quantity,
    lineTotal: variant.unitPrice * quantity,
  }));
}

function eventRows(order: GeneratedOrder, adminId: string): Prisma.OrderEventCreateManyInput[] {
  return order.lifecycle.events.map((event, index) => ({
    id: seedId("order-event", `${order.number}:${index}`),
    orderId: orderIdOf(order),
    type: event.type,
    message: event.message,
    fromStatus: event.fromStatus,
    toStatus: event.toStatus,
    actorId: event.isStaffAction ? adminId : null,
    createdAt: event.at,
  }));
}

function paymentRow(order: GeneratedOrder): Prisma.PaymentCreateManyInput {
  return {
    id: seedId("payment", order.number),
    orderId: orderIdOf(order),
    provider: PaymentProvider.DEMO,
    status: order.lifecycle.state.paymentStatus,
    amount: order.totals.grandTotal,
    currency: STORE.currency,
    providerRef: `${DEMO_REFERENCE_PREFIX}${order.number}`,
    method: DEMO_PAYMENT_METHOD,
    failureReason: order.failureReason,
    createdAt: order.placedAt,
    updatedAt: order.lifecycle.paymentUpdatedAt,
  };
}

/** @param adminId recorded as the actor of every step staff took (packing, shipping, refunds) */
export function buildOrderTables(orders: readonly GeneratedOrder[], adminId: string): OrderTables {
  return {
    orders: orders.map(orderRow),
    items: orders.flatMap(itemRows),
    events: orders.flatMap((order) => eventRows(order, adminId)),
    payments: orders.map(paymentRow),
  };
}

/**
 * True when the order service would have put the units back on the shelf: the order was cancelled or
 * refunded before its parcel left (see restoreStock in src/server/orders/transition-writes.ts).
 */
function endedBeforeShipping(order: GeneratedOrder): boolean {
  const { status, fulfillmentStatus } = order.lifecycle.state;
  return (status === OrderStatus.CANCELLED || status === OrderStatus.REFUNDED) && !hasShipped(fulfillmentStatus);
}

/**
 * Product.salesCount, kept the way the order service keeps it: a sale counts from the order on, and
 * only an order that ends before its parcel leaves takes its units back. Counting it the same way
 * means cancelling a seeded open order later leaves an exact count.
 */
export function unitsSoldByProduct(orders: readonly GeneratedOrder[]): Map<string, number> {
  const sold = new Map<string, number>();
  for (const order of orders) {
    if (endedBeforeShipping(order)) continue;
    for (const line of order.lines) sold.set(line.product.id, (sold.get(line.product.id) ?? 0) + line.quantity);
  }
  return sold;
}

/** Coupon.usageCount: orders that used the code and were not cancelled, which gives a redemption back. */
export function redemptionsByCoupon(orders: readonly GeneratedOrder[]): Map<CouponCode, number> {
  const usage = new Map<CouponCode, number>();
  for (const order of orders) {
    const code = order.coupon?.seed.code;
    if (code && order.lifecycle.state.status !== OrderStatus.CANCELLED) usage.set(code, (usage.get(code) ?? 0) + 1);
  }
  return usage;
}
