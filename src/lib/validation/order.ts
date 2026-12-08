/**
 * Validation for order lookups and order changes: guest tracking, customer cancellation and the
 * status changes the admin dashboard makes through `transitionOrder`.
 */
import { z } from "zod";

import { STORE } from "@/config/store";
import { isOrderNumber, normalizeOrderNumber } from "@/domain/orders";
import { FulfillmentStatus, OrderStatus } from "@/generated/prisma/enums";

import { checkoutEmailSchema } from "./checkout";

const ORDER_NUMBER_MESSAGE = `Enter the order number from your confirmation email, for example ${STORE.orderNumberPrefix}-7K4P2Q`;
const CARRIER_MAX_LENGTH = 60;
const TRACKING_NUMBER_MAX_LENGTH = 60;
export const ORDER_NOTE_MAX_LENGTH = 1000;
const ID_MAX_LENGTH = 64;

/** Trimmed and uppercased, so "sot-7k4p2q " finds its order. */
export const orderNumberSchema = z
  .string({ error: ORDER_NUMBER_MESSAGE })
  .transform(normalizeOrderNumber)
  .refine(isOrderNumber, ORDER_NUMBER_MESSAGE);

export const trackOrderSchema = z.object({
  orderNumber: orderNumberSchema,
  email: checkoutEmailSchema,
});
export type TrackOrderInput = z.infer<typeof trackOrderSchema>;

export const cancelOrderSchema = z.object({
  orderNumber: orderNumberSchema,
});

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((value) => (value ? value : null));

/** Input of `transitionOrder` apart from the actor, who comes from the session. */
export const transitionOrderSchema = z
  .object({
    orderId: z.string().trim().min(1, "Missing order").max(ID_MAX_LENGTH, "Unknown order"),
    status: z.enum(OrderStatus).nullish().transform((value) => value ?? undefined),
    fulfillmentStatus: z.enum(FulfillmentStatus).nullish().transform((value) => value ?? undefined),
    carrier: optionalText(CARRIER_MAX_LENGTH, `Keep the carrier under ${CARRIER_MAX_LENGTH} characters`),
    trackingNumber: optionalText(
      TRACKING_NUMBER_MAX_LENGTH,
      `Keep the tracking number under ${TRACKING_NUMBER_MAX_LENGTH} characters`,
    ),
    note: optionalText(ORDER_NOTE_MAX_LENGTH, `Keep the note under ${ORDER_NOTE_MAX_LENGTH} characters`),
  })
  .refine(
    (input) => input.status || input.fulfillmentStatus || input.carrier || input.trackingNumber || input.note,
    { message: "Choose a change to make", path: ["status"] },
  );
export type TransitionOrderFields = z.infer<typeof transitionOrderSchema>;

/** 1-based page number for order history; anything unusable becomes page 1. */
export const orderPageSchema = z.coerce.number().int().min(1).catch(1);
