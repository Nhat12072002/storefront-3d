/**
 * Newsletter subscribers and contact messages. Subscribers come from three places: account holders who
 * opted in, guests who ticked the box at checkout, and visitors who only left an email address.
 */
import type { Prisma } from "@/generated/prisma/client";
import { FulfillmentStatus, OrderStatus } from "@/generated/prisma/enums";
import { contactMessageSchema, type NewsletterSource } from "@/lib/validation/engagement";

import { CONTACT_MESSAGES, type ContactOrderLink, type SeedContactMessage } from "../engagement";
import { MINUTES_PER_DAY, MINUTES_PER_HOUR, daysAfter, daysBefore, minutesAfter, minutesBefore } from "../support/clock";
import { seedId } from "../support/ids";
import type { Rng } from "../support/random";

import type { GeneratedOrder } from "./orders/history";
import type { Person, PersonFactory } from "./people";

/** Size of the mailing list, including the people who have since unsubscribed. */
export const NEWSLETTER_SUBSCRIBER_TARGET = 80;
const GUEST_CHECKOUT_OPT_IN_CHANCE = 0.15;
const UNSUBSCRIBE_CHANCE = 0.08;
const UNSUBSCRIBE_AFTER_DAYS = { min: 7, max: 200 } as const;
/** Account holders who opted in joined the list within a month of signing up. */
const ACCOUNT_SIGN_UP_DELAY_MINUTES = 30 * MINUTES_PER_DAY;
const VISITOR_SIGN_UP_MINUTES_AGO = { min: MINUTES_PER_DAY, max: 420 * MINUTES_PER_DAY } as const;
const VISITOR_SOURCES: readonly NewsletterSource[] = ["footer", "footer", "footer", "home", "home"];

/** When order-linked contact messages were sent, relative to the order. */
const TRACKING_QUESTION_MINUTES_AGO = 3 * MINUTES_PER_HOUR;
const COURIER_NOTE_MINUTES_AFTER_ORDER = 25;
const RECENT_ORDER_MIN_DAYS_AGO = 15;
const WARRANTY_QUESTION_DAYS_AFTER_DELIVERY = 25;
const RETURN_QUESTION_DAYS_AFTER_DELIVERY = 2;
const VISITOR_MESSAGE_HOUR_SPREAD = { min: MINUTES_PER_HOUR, max: 10 * MINUTES_PER_HOUR } as const;

interface Subscription {
  email: string;
  source: NewsletterSource | null;
  createdAt: Date;
}

export interface EngagementInput {
  accounts: readonly Person[];
  orders: readonly GeneratedOrder[];
  factory: PersonFactory;
  demoCustomer: Person;
  now: Date;
}

function accountSubscriptions(accounts: readonly Person[], now: Date, rng: Rng): Subscription[] {
  return accounts.flatMap((person) => {
    if (!person.marketingOptIn || !person.createdAt) return [];
    const joinedAt = minutesAfter(person.createdAt, rng.int(0, ACCOUNT_SIGN_UP_DELAY_MINUTES));
    return [{ email: person.email, source: rng.pick(VISITOR_SOURCES), createdAt: joinedAt > now ? now : joinedAt }];
  });
}

function guestSubscriptions(orders: readonly GeneratedOrder[], rng: Rng): Subscription[] {
  return orders
    .filter((order) => order.customer.userId === null && rng.chance(GUEST_CHECKOUT_OPT_IN_CHANCE))
    .map((order) => ({ email: order.customer.email, source: "checkout" as const, createdAt: order.placedAt }));
}

function visitorSubscriptions(count: number, input: EngagementInput, rng: Rng): Subscription[] {
  return Array.from({ length: Math.max(0, count) }, (_, index) => {
    const stream = rng.fork(`visitor-${index}`);
    const minutesAgo = stream.int(VISITOR_SIGN_UP_MINUTES_AGO.min, VISITOR_SIGN_UP_MINUTES_AGO.max);
    return { email: input.factory.create(stream).email, source: stream.pick(VISITOR_SOURCES), createdAt: minutesBefore(input.now, minutesAgo) };
  });
}

function unsubscribedAt(subscription: Subscription, now: Date, rng: Rng): Date | null {
  if (!rng.chance(UNSUBSCRIBE_CHANCE)) return null;
  const leftAt = daysAfter(subscription.createdAt, rng.int(UNSUBSCRIBE_AFTER_DAYS.min, UNSUBSCRIBE_AFTER_DAYS.max));
  return leftAt < now ? leftAt : null;
}

export function buildNewsletterRows(input: EngagementInput, rng: Rng): Prisma.NewsletterSubscriberCreateManyInput[] {
  const known = [
    ...accountSubscriptions(input.accounts, input.now, rng.fork("accounts")),
    ...guestSubscriptions(input.orders, rng.fork("guests")),
  ];
  const all = [...known, ...visitorSubscriptions(NEWSLETTER_SUBSCRIBER_TARGET - known.length, input, rng.fork("visitors"))];
  return all
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.email.localeCompare(b.email))
    .map((subscription) => ({
      id: seedId("subscriber", subscription.email),
      email: subscription.email,
      source: subscription.source,
      unsubscribedAt: unsubscribedAt(subscription, input.now, rng.fork(`unsubscribe:${subscription.email}`)),
      createdAt: subscription.createdAt,
    }));
}

interface Sender {
  name: string;
  email: string;
  orderNumber: string | null;
  sentAt: Date;
}

function latestBy(orders: readonly GeneratedOrder[], dateOf: (order: GeneratedOrder) => Date | null): GeneratedOrder | null {
  return orders.reduce<GeneratedOrder | null>((best, order) => {
    const date = dateOf(order);
    const bestDate = best ? dateOf(best) : null;
    return date && (!bestDate || date > bestDate) ? order : best;
  }, null);
}

/** The order's customer, writing at `sentAt`; null when there is no order or the moment is still to come. */
function senderOf(order: GeneratedOrder | null, sentAt: Date | null, now: Date): Sender | null {
  if (!order || !sentAt || sentAt > now) return null;
  const { firstName, lastName, email } = order.customer;
  return { name: `${firstName} ${lastName}`, email, orderNumber: order.number, sentAt };
}

function inTransitSender(orders: readonly GeneratedOrder[], now: Date): Sender | null {
  const order = orders.find((candidate) => candidate.lifecycle.state.fulfillmentStatus === FulfillmentStatus.IN_TRANSIT);
  return senderOf(order ?? null, minutesBefore(now, TRACKING_QUESTION_MINUTES_AGO), now);
}

function recentOrderSender(orders: readonly GeneratedOrder[], now: Date): Sender | null {
  const cutoff = daysBefore(now, RECENT_ORDER_MIN_DAYS_AGO);
  const candidates = orders.filter((order) => order.placedAt <= cutoff && order.lifecycle.state.status !== OrderStatus.CANCELLED);
  const order = latestBy(candidates, (candidate) => candidate.placedAt);
  return senderOf(order, order ? minutesAfter(order.placedAt, COURIER_NOTE_MINUTES_AFTER_ORDER) : null, now);
}

/** Latest order, by the moment `askedAt` gives, whose question was asked before seeding. */
function askedBefore(orders: readonly GeneratedOrder[], askedAt: (order: GeneratedOrder) => Date | null, now: Date): Sender | null {
  const asked = orders.filter((order) => {
    const at = askedAt(order);
    return at !== null && at <= now;
  });
  const order = latestBy(asked, askedAt);
  return senderOf(order, order ? askedAt(order) : null, now);
}

function warrantySender(orders: readonly GeneratedOrder[], now: Date): Sender | null {
  const withHeadphones = orders.filter((order) => order.lines.some((line) => line.product.seed.category === "headphones"));
  return askedBefore(
    withHeadphones,
    ({ lifecycle: { state } }) =>
      state.status === OrderStatus.DELIVERED && state.deliveredAt
        ? daysAfter(state.deliveredAt, WARRANTY_QUESTION_DAYS_AFTER_DELIVERY)
        : null,
    now,
  );
}

function returnSender(orders: readonly GeneratedOrder[], now: Date): Sender | null {
  return askedBefore(
    orders,
    ({ lifecycle: { state } }) =>
      state.fulfillmentStatus === FulfillmentStatus.RETURNED && state.deliveredAt
        ? daysAfter(state.deliveredAt, RETURN_QUESTION_DAYS_AFTER_DELIVERY)
        : null,
    now,
  );
}

/** The customer who wrote about a seeded order. The demo customer's orders are left alone. */
function orderSender(link: ContactOrderLink, input: EngagementInput): Sender | null {
  const orders = input.orders.filter((order) => order.customer.email !== input.demoCustomer.email);
  switch (link) {
    case "in-transit":
      return inTransitSender(orders, input.now);
    case "recent-order":
      return recentOrderSender(orders, input.now);
    case "delivered-headphones":
      return warrantySender(orders, input.now);
    case "returned":
      return returnSender(orders, input.now);
  }
}

function visitorSender(daysAgo: number, input: EngagementInput, rng: Rng): Sender {
  const person = input.factory.create(rng);
  const minutesAgo = daysAgo * MINUTES_PER_DAY + rng.int(VISITOR_MESSAGE_HOUR_SPREAD.min, VISITOR_MESSAGE_HOUR_SPREAD.max);
  return { name: `${person.firstName} ${person.lastName}`, email: person.email, orderNumber: null, sentAt: minutesBefore(input.now, minutesAgo) };
}

function contactRow(message: SeedContactMessage, sender: Sender): Prisma.ContactMessageCreateManyInput {
  const checked = contactMessageSchema.safeParse({ ...sender, topic: message.topic, message: message.message });
  if (!checked.success) throw new Error(`Contact message "${message.key}" would be refused by the form: ${checked.error.message}`);
  return {
    id: seedId("contact-message", message.key),
    name: checked.data.name,
    email: checked.data.email,
    topic: checked.data.topic,
    orderNumber: checked.data.orderNumber,
    message: checked.data.message,
    status: message.status,
    createdAt: sender.sentAt,
  };
}

/** Contact messages, oldest first. An order-linked message is left out when the history has no matching order. */
export function buildContactRows(input: EngagementInput, rng: Rng): Prisma.ContactMessageCreateManyInput[] {
  const sent = CONTACT_MESSAGES.flatMap((message) => {
    const sender =
      "order" in message.author
        ? orderSender(message.author.order, input)
        : visitorSender(message.author.visitorDaysAgo, input, rng.fork(message.key));
    return sender ? [{ message, sender }] : [];
  });
  return sent
    .sort((a, b) => a.sender.sentAt.getTime() - b.sender.sentAt.getTime())
    .map(({ message, sender }) => contactRow(message, sender));
}
