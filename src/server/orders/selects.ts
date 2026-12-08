import "server-only";

import type { Prisma } from "@/generated/prisma/client";

/** What order lists read: enough for a row with a thumbnail, never the whole order. */
export const orderSummarySelect = {
  id: true,
  number: true,
  email: true,
  status: true,
  paymentStatus: true,
  fulfillmentStatus: true,
  grandTotal: true,
  currency: true,
  placedAt: true,
  shippingAddress: true,
  items: { orderBy: { id: "asc" }, select: { quantity: true, imageUrl: true } },
} satisfies Prisma.OrderSelect;

export const orderDetailSelect = {
  id: true,
  number: true,
  userId: true,
  email: true,
  phone: true,
  status: true,
  paymentStatus: true,
  fulfillmentStatus: true,
  currency: true,
  subtotal: true,
  discountTotal: true,
  shippingTotal: true,
  taxTotal: true,
  grandTotal: true,
  couponCode: true,
  shippingMethodName: true,
  shippingMethod: { select: { minDays: true, maxDays: true } },
  shippingAddress: true,
  billingAddress: true,
  customerNote: true,
  carrier: true,
  trackingNumber: true,
  placedAt: true,
  paidAt: true,
  shippedAt: true,
  deliveredAt: true,
  cancelledAt: true,
  items: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      productSlug: true,
      productName: true,
      variantName: true,
      sku: true,
      imageUrl: true,
      unitPrice: true,
      quantity: true,
      lineTotal: true,
    },
  },
  payments: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, provider: true, status: true, amount: true, currency: true, method: true, createdAt: true },
  },
  events: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, type: true, message: true, toStatus: true, createdAt: true },
  },
} satisfies Prisma.OrderSelect;

export type OrderSummaryRow = Prisma.OrderGetPayload<{ select: typeof orderSummarySelect }>;
export type OrderDetailRow = Prisma.OrderGetPayload<{ select: typeof orderDetailSelect }>;
