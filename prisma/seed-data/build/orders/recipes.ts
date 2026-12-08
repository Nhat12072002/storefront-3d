/**
 * Orders written by hand. The demo customer gets a short, believable history to explore after signing
 * in (a delivered order, one they cancelled, one on its way and one they can still cancel), the admin
 * gets an order in every open state of the pipeline, and one order shows a declined demo payment.
 *
 * Recipes fix the basket, the timing or both; pricing, coupons and every status change still go
 * through the same code as the generated history.
 */
import type { CouponCode } from "../../coupons";
import type { ShippingMethodCode } from "../../shipping";
import { MINUTES_PER_DAY, MINUTES_PER_HOUR } from "../../support/clock";

import type { RecipeLine } from "./basket";
import type { Actor, Stage } from "./lifecycle";
import type { Outcome } from "./timeline";

/** Who places the order: the demo customer, any shopper picked like the generated ones, or a declined guest. */
export type RecipeShopper = "demo-customer" | "any" | "declined-guest";

/** A step and how many minutes after the order was placed it happened. */
export type ScriptStep = readonly [stage: Stage, minutesAfterPlacing: number, actor?: Actor];

export type RecipeStory = { outcome: Outcome } | { script: readonly ScriptStep[] };

export interface OrderRecipe {
  key: string;
  shopper: RecipeShopper;
  placedMinutesAgo: number;
  /** Omitted: a basket picked like any other. */
  lines?: readonly RecipeLine[];
  /** Omitted: a method picked like any other. */
  method?: ShippingMethodCode;
  /** A code to apply, null for none, omitted to choose like any other order. */
  couponCode?: CouponCode | null;
  /** Label of the demo customer's saved address the order ships to. */
  addressLabel?: string;
  story: RecipeStory;
  /** Omitted: a note picked like any other order. */
  customerNote?: string | null;
}

function ago(days: number, hours: number, minutes = 0): number {
  return days * MINUTES_PER_DAY + hours * MINUTES_PER_HOUR + minutes;
}

const HOUR = MINUTES_PER_HOUR;

export const DEMO_CUSTOMER_RECIPES: readonly OrderRecipe[] = [
  {
    key: "demo-first-order",
    shopper: "demo-customer",
    placedMinutesAgo: ago(148, 5, 40),
    lines: [
      { slug: "sotto-one", colorKey: "graphite", optionLabel: "Leather pads" },
      { slug: "halde-arc", colorKey: "walnut" },
    ],
    method: "standard",
    couponCode: "WELCOME10",
    addressLabel: "Home",
    story: { outcome: "completed" },
    customerNote: "Buzz 3B. If I am out, the neighbour in 3A has agreed to take it.",
  },
  {
    key: "demo-cancelled",
    shopper: "demo-customer",
    placedMinutesAgo: ago(63, 5, 15),
    lines: [{ slug: "calder-can", colorKey: "ink" }],
    method: "express",
    couponCode: null,
    addressLabel: "Studio",
    story: { script: [["PAID", 3], ["CANCELLED", 47, "customer"]] },
    customerNote: null,
  },
  {
    key: "demo-in-transit",
    shopper: "demo-customer",
    placedMinutesAgo: ago(4, 2, 30),
    lines: [{ slug: "okuri-tt1", colorKey: "walnut" }],
    method: "standard",
    couponCode: null,
    addressLabel: "Home",
    story: {
      script: [
        ["PAID", 2],
        ["PROCESSING", 11 * HOUR],
        ["PACKED", 14 * HOUR],
        ["SHIPPED", 22 * HOUR],
        ["IN_TRANSIT", 31 * HOUR],
      ],
    },
    customerNote: null,
  },
  {
    key: "demo-paid",
    shopper: "demo-customer",
    placedMinutesAgo: ago(0, 2, 10),
    lines: [{ slug: "sotto-bud", colorKey: "blueprint" }],
    method: "standard",
    couponCode: null,
    addressLabel: "Home",
    story: { script: [["PAID", 2]] },
    customerNote: null,
  },
];

/** The open end of the pipeline: what the admin finds waiting on the day of seeding. */
export const PIPELINE_RECIPES: readonly OrderRecipe[] = [
  { key: "pending-a", shopper: "any", placedMinutesAgo: ago(0, 0, 18), story: { script: [] } },
  { key: "pending-b", shopper: "any", placedMinutesAgo: ago(0, 0, 52), story: { script: [] } },
  { key: "pending-c", shopper: "any", placedMinutesAgo: ago(0, 3, 10), story: { script: [] } },
  { key: "paid-a", shopper: "any", placedMinutesAgo: ago(0, 5, 35), story: { script: [["PAID", 3]] } },
  {
    key: "processing-a",
    shopper: "any",
    placedMinutesAgo: ago(0, 14, 20),
    story: { script: [["PAID", 2], ["PROCESSING", 9 * HOUR]] },
  },
  {
    key: "packed-a",
    shopper: "any",
    placedMinutesAgo: ago(0, 22, 45),
    story: { script: [["PAID", 4], ["PROCESSING", 6 * HOUR], ["PACKED", 9 * HOUR + 30]] },
  },
  {
    key: "shipped-a",
    shopper: "any",
    placedMinutesAgo: ago(1, 16),
    story: { script: [["PAID", 1], ["PROCESSING", 5 * HOUR], ["PACKED", 8 * HOUR], ["SHIPPED", 19 * HOUR]] },
  },
  {
    key: "declined",
    shopper: "declined-guest",
    placedMinutesAgo: ago(9, 4),
    couponCode: null,
    story: { script: [["PAYMENT_FAILED", 1]] },
    customerNote: null,
  },
];

export const ORDER_RECIPES: readonly OrderRecipe[] = [...DEMO_CUSTOMER_RECIPES, ...PIPELINE_RECIPES];
