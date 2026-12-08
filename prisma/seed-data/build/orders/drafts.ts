/**
 * Order drafts: who orders, where it goes, what is in the basket, how it ships and how its story ends.
 * A draft is everything about an order that does not depend on the orders placed before it; coupons,
 * which do, are settled in ./history.ts.
 */
import type { AddressSnapshot } from "@/types/order";

import type { CouponCode } from "../../coupons";
import type { Rng } from "../../support/random";
import type { CatalogProduct } from "../catalog";
import type { ShippingMethodRecord } from "../commerce";
import type { Person, PersonFactory } from "../people";

import { pickBasket, resolveRecipeLine, type BasketLine } from "./basket";
import { pickCustomerNote } from "./fulfilment";
import { pickShippingMethod, requireShippingMethod } from "./pricing";
import type { OrderRecipe, RecipeStory } from "./recipes";
import { OUTCOMES, OUTCOME_WEIGHTS } from "./timeline";

export interface DraftContext {
  catalog: readonly CatalogProduct[];
  methods: readonly ShippingMethodRecord[];
  /** Customers with an account who may be picked at random (not the admin or the demo customer). */
  customers: readonly Person[];
  demoCustomer: Person;
  factory: PersonFactory;
}

export interface OrderDraft {
  placedAt: Date;
  customer: Person;
  shippingAddress: AddressSnapshot;
  billingAddress: AddressSnapshot;
  lines: BasketLine[];
  method: ShippingMethodRecord;
  /** A code to apply, null for none, undefined to choose like any other order. */
  couponCode: CouponCode | null | undefined;
  story: RecipeStory;
  customerNote: string | null;
}

/**
 * Share of orders placed without an account. Many shoppers buy once and never sign up; it also keeps the
 * sixty account holders at a believable number of orders a year each.
 */
const GUEST_SHARE = 0.5;
/** Share of orders from a customer with two saved addresses that go to the second one. */
const SECOND_ADDRESS_SHARE = 0.3;
/** Share of orders billed to another address than the one they ship to, where the customer has one. */
const SEPARATE_BILLING_SHARE = 0.25;
/**
 * Tag that makes the demo payment provider decline: DEMO_DECLINE_EMAIL_TAG in
 * src/lib/payments/demo-provider.ts, which is server-only and cannot be imported here.
 */
const DEMO_DECLINE_EMAIL_TAG = "+decline";

/** The address as the order stores it: the snapshot fields only, absent parts as null. */
export function toSnapshot(address: AddressSnapshot): AddressSnapshot {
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

function pickShopper(context: DraftContext, placedAt: Date, rng: Rng): Person {
  const registered = context.customers.filter((customer) => customer.createdAt !== null && customer.createdAt <= placedAt);
  if (registered.length === 0 || rng.chance(GUEST_SHARE)) return context.factory.createGuest(rng.fork("guest"));
  return rng.weighted(registered, (customer) => customer.orderWeight);
}

function pickAddresses(customer: Person, rng: Rng): { shipping: AddressSnapshot; billing: AddressSnapshot } {
  const [first, second] = customer.addresses;
  if (!first) throw new Error(`${customer.email} has no address to ship to.`);
  const shipping = second && rng.chance(SECOND_ADDRESS_SHARE) ? second : first;
  const other = shipping === first ? second : first;
  const billing = other && rng.chance(SEPARATE_BILLING_SHARE) ? other : shipping;
  return { shipping: toSnapshot(shipping), billing: toSnapshot(billing) };
}

function addressLabelled(customer: Person, label: string | undefined): AddressSnapshot {
  const address =
    label === undefined ? customer.addresses[0] : customer.addresses.find((candidate) => candidate.label === label);
  if (!address) throw new Error(`${customer.email} has no saved address labelled "${label ?? ""}".`);
  return toSnapshot(address);
}

/** A guest whose email carries the decline tag, so the demo provider's own rule explains the failure. */
function declinedGuest(context: DraftContext, rng: Rng): Person {
  const guest = context.factory.createGuest(rng.fork("guest"));
  const email = guest.email.replace("@", `${DEMO_DECLINE_EMAIL_TAG}@`);
  context.factory.reserve(email);
  return { ...guest, email };
}

/** An order of the generated history. */
export function draftGeneratedOrder(context: DraftContext, placedAt: Date, rng: Rng): OrderDraft {
  const customer = pickShopper(context, placedAt, rng);
  const { shipping, billing } = pickAddresses(customer, rng);
  return {
    placedAt,
    customer,
    shippingAddress: shipping,
    billingAddress: billing,
    lines: pickBasket(context.catalog, placedAt, rng.fork("basket")),
    method: pickShippingMethod(context.methods, shipping.country, rng),
    couponCode: undefined,
    story: { outcome: rng.weighted(OUTCOMES, (outcome) => OUTCOME_WEIGHTS[outcome]) },
    customerNote: pickCustomerNote(rng),
  };
}

function recipeShopper(recipe: OrderRecipe, context: DraftContext, placedAt: Date, rng: Rng): Person {
  if (recipe.shopper === "demo-customer") return context.demoCustomer;
  if (recipe.shopper === "declined-guest") return declinedGuest(context, rng);
  return pickShopper(context, placedAt, rng);
}

/** An order written by hand; whatever the recipe leaves open is picked like a generated order. */
export function draftRecipeOrder(recipe: OrderRecipe, context: DraftContext, placedAt: Date, rng: Rng): OrderDraft {
  const customer = recipeShopper(recipe, context, placedAt, rng);
  const addresses =
    recipe.shopper === "demo-customer"
      ? { shipping: addressLabelled(customer, recipe.addressLabel), billing: addressLabelled(customer, recipe.addressLabel) }
      : pickAddresses(customer, rng);
  const country = addresses.shipping.country;
  return {
    placedAt,
    customer,
    shippingAddress: addresses.shipping,
    billingAddress: addresses.billing,
    lines: recipe.lines
      ? recipe.lines.map((line) => resolveRecipeLine(context.catalog, line))
      : pickBasket(context.catalog, placedAt, rng.fork("basket")),
    method: recipe.method
      ? requireShippingMethod(context.methods, recipe.method, country)
      : pickShippingMethod(context.methods, country, rng),
    couponCode: recipe.couponCode,
    story: recipe.story,
    customerNote: recipe.customerNote === undefined ? pickCustomerNote(rng) : recipe.customerNote,
  };
}
