/**
 * The four policy sheets (shipping, returns and warranty, privacy, terms of sale), as data.
 * Every figure comes from STORE, POLICIES, the cookie settings or the shipping methods checkout
 * charges (`HelpFacts`), so a policy can never promise something the store does not do.
 */
import { POLICY_SLUGS, routes, type PolicySlug } from "@/config/routes";
import { POLICIES, STORE } from "@/config/store";
import { COOKIE_MAX_AGE } from "@/lib/cookies";

import {
  deliveryDaysShort,
  destinationsInProse,
  destinationsShort,
  formatPrice,
  joinWords,
  shippingCountryNames,
  shipsEverywhere,
  type ContentLink,
  type HelpFacts,
  type ShippingMethodFacts,
} from "./facts";

export type PolicyBlock =
  | { kind: "paragraph"; text: string }
  /** bullets: a plain list; steps: numbered, in order; columns: short names set in columns. */
  | { kind: "list"; style: "bullets" | "steps" | "columns"; items: readonly string[] }
  | { kind: "table"; caption: string; columns: readonly string[]; rows: ReadonlyArray<readonly string[]> }
  | { kind: "links"; links: readonly ContentLink[] }
  /** A remark set apart from the text: what the demo does differently. */
  | { kind: "note"; label: string; text: string };

export interface PolicySection {
  /** Anchor id, unique on the sheet. */
  id: string;
  title: string;
  blocks: readonly PolicyBlock[];
}

export interface PolicyMeta {
  slug: PolicySlug;
  /** The sheet's heading, and its name in lists ("Returns and warranty"). */
  title: string;
  /** The document title in the browser tab and search results. */
  documentTitle: string;
  /** One or two sentences under the heading; also the meta description. */
  summary: string;
  /** Date of the last change, "YYYY-MM-DD". Change it with the copy. */
  lastUpdated: string;
}

export const POLICY_META: Readonly<Record<PolicySlug, PolicyMeta>> = {
  shipping: {
    slug: "shipping",
    title: "Shipping",
    documentTitle: "Shipping policy",
    summary: `Where we ship, what each method costs and how long it takes. Standard shipping is free from ${formatPrice(POLICIES.freeShippingThresholdCents)}.`,
    lastUpdated: "2026-11-24",
  },
  returns: {
    slug: "returns",
    title: "Returns and warranty",
    documentTitle: "Returns and warranty",
    summary: `${POLICIES.returnWindowDays} days to send anything back, and a ${POLICIES.warrantyYears}-year warranty on every product.`,
    lastUpdated: "2026-11-24",
  },
  privacy: {
    slug: "privacy",
    title: "Privacy",
    documentTitle: "Privacy policy",
    summary: "What the shop keeps about you, why, and the cookies it sets. Short, because the shop keeps little.",
    lastUpdated: "2026-12-10",
  },
  terms: {
    slug: "terms",
    title: "Terms of sale",
    documentTitle: "Terms of sale",
    summary: "How an order, its price and its payment work here, in plain words.",
    lastUpdated: "2026-10-30",
  },
};

export function isPolicySlug(value: string): value is PolicySlug {
  return (POLICY_SLUGS as readonly string[]).includes(value);
}

/** The demo remark every sheet ends with. */
function demoSection(text: string): PolicySection {
  return { id: "this-is-a-demo", title: "This is a demo", blocks: [{ kind: "note", label: "Demo store", text }] };
}

function methodRow(method: ShippingMethodFacts): string[] {
  const price = formatPrice(method.price);
  const priceCell = method.freeOver === null ? price : `${price}, free from ${formatPrice(method.freeOver)}`;
  return [method.name, priceCell, deliveryDaysShort(method), destinationsShort(method)];
}

/** Names the countries of each method that does not reach everywhere, so checkout holds no surprise. */
function limitedNotes(methods: readonly ShippingMethodFacts[]): PolicyBlock[] {
  return methods
    .filter((method) => !shipsEverywhere(method))
    .map((method): PolicyBlock => ({
      kind: "paragraph",
      text: `${method.name} reaches ${destinationsInProse(method)} only. Checkout offers it for an address there.`,
    }));
}

/** "Standard shipping is free when…", naming the methods that can be free. */
function freeShippingBlocks(methods: readonly ShippingMethodFacts[]): PolicyBlock[] {
  const freeMethods = methods.filter((method) => method.freeOver !== null).map((method) => method.name);
  const threshold = formatPrice(POLICIES.freeShippingThresholdCents);
  const freeLine: PolicyBlock[] =
    freeMethods.length > 0
      ? [{ kind: "paragraph", text: `${joinWords(freeMethods)} shipping is free when your order comes to ${threshold} or more after discounts. The cart shows how far you are from it.` }]
      : [];
  return [
    ...freeLine,
    { kind: "paragraph", text: "Some coupons make any method free. Checkout always shows the shipping price before you pay." },
  ];
}

function shippingSections({ shippingMethods }: HelpFacts): PolicySection[] {
  return [
    {
      id: "where-we-ship",
      title: "Where we ship",
      blocks: [
        { kind: "paragraph", text: `We ship to ${shippingCountryNames().length} countries. Checkout only offers these, and only the methods that reach your address.` },
        { kind: "list", style: "columns", items: shippingCountryNames() },
      ],
    },
    {
      id: "methods-and-prices",
      title: "Methods and prices",
      blocks: [
        {
          kind: "table",
          caption: "Shipping methods, their prices, delivery times and destinations",
          columns: ["Method", "Price", "Delivery", "Ships to"],
          rows: shippingMethods.map(methodRow),
        },
        ...limitedNotes(shippingMethods),
      ],
    },
    { id: "free-shipping", title: "Free shipping", blocks: freeShippingBlocks(shippingMethods) },
    {
      id: "delivery-times",
      title: "Delivery times",
      blocks: [
        { kind: "paragraph", text: "Delivery days are calendar days, counted from the day an order is paid, and again from the day it ships once it is on its way." },
        { kind: "paragraph", text: "The order page shows the estimate for your order. Once it is delivered, the estimate makes way for the date it arrived." },
      ],
    },
    {
      id: "following-your-order",
      title: "Following your order",
      blocks: [
        { kind: "paragraph", text: "Every method is tracked. Once a parcel ships, the order page shows the carrier and the tracking number." },
        {
          kind: "links",
          links: [
            { label: "Track an order", href: routes.trackOrder() },
            { label: "Your orders", href: routes.accountOrders() },
          ],
        },
      ],
    },
    {
      id: "duties-and-taxes",
      title: "Duties and taxes",
      blocks: [
        { kind: "paragraph", text: `Prices are in ${STORE.currency} and exclude tax. Checkout adds the estimated sales tax, VAT or GST for your address; shipping is not taxed.` },
        { kind: "paragraph", text: "Some countries charge import duties when a parcel arrives. The carrier collects them; we do not." },
      ],
    },
    demoSection("No parcel leaves the studio. Orders are stored so the tracking pages have something to show, and every date on them is an estimate."),
  ];
}

function returnsSections(): PolicySection[] {
  const writeToUs: ContentLink = { label: "Start a return", href: `${routes.contact()}?topic=returns` };
  return [
    {
      id: "return-window",
      title: `${POLICIES.returnWindowDays} days to change your mind`,
      blocks: [
        { kind: "paragraph", text: `You have ${POLICIES.returnWindowDays} days from delivery to send back anything you bought here, for any reason.` },
      ],
    },
    {
      id: "what-we-take-back",
      title: "What we take back",
      blocks: [
        {
          kind: "list",
          style: "bullets",
          items: [
            "Pieces that are unused, with every part and accessory they came with.",
            "In the original box. Opening it is fine; that is how you look inside.",
            "Earbuds and ear tips that have been worn only come back when they are faulty.",
          ],
        },
      ],
    },
    {
      id: "how-to-send-something-back",
      title: "How to send something back",
      blocks: [
        {
          kind: "list",
          style: "steps",
          items: [
            "Write to the studio with the order number and what you are sending back.",
            "We reply with the return address and a prepaid label.",
            "Pack the piece in its box and hand it to the carrier.",
            "We refund it once it is back at the studio and checked.",
          ],
        },
        { kind: "links", links: [writeToUs] },
      ],
    },
    {
      id: "refunds",
      title: "Refunds",
      blocks: [
        { kind: "paragraph", text: "Refunds go to the payment method you used, for the price you paid. Shipping is refunded too when the whole order comes back, or when a piece arrived faulty." },
      ],
    },
    {
      id: "warranty",
      title: `${POLICIES.warrantyYears}-year warranty`,
      blocks: [
        { kind: "paragraph", text: `Every product has a ${POLICIES.warrantyYears}-year warranty against faults in materials and workmanship, counted from delivery. We repair or replace the piece, or refund it when neither is possible.` },
        { kind: "paragraph", text: "The warranty does not cover:" },
        {
          kind: "list",
          style: "bullets",
          items: [
            "Wear: ear cushions, ear tips and cables age with use.",
            "Damage from a fall, from liquid, or from a repair made elsewhere.",
            "Loss or theft.",
          ],
        },
      ],
    },
    {
      id: "damaged-on-arrival",
      title: "Damaged or faulty on arrival",
      blocks: [
        { kind: "paragraph", text: "Write to us with the order number and a photo. We send a replacement or refund it in full, shipping included, and collect the piece at our cost." },
        { kind: "links", links: [writeToUs] },
      ],
    },
    demoSection("Nothing is charged in this demo, so there is nothing to refund, and no parcel is collected."),
  ];
}

const SECONDS_PER_DAY = 60 * 60 * 24;

function cookieDays(maxAgeSeconds: number): string {
  const days = Math.round(maxAgeSeconds / SECONDS_PER_DAY);
  return days === 1 ? "1 day" : `${days} days`;
}

function privacySections(): PolicySection[] {
  return [
    {
      id: "what-we-keep",
      title: "What we keep",
      blocks: [
        {
          kind: "list",
          style: "bullets",
          items: [
            "Your account: name, email address, a phone number if you give one, and a hashed password. Nobody, us included, can read the password itself.",
            "The devices you are signed in on: the browser and when it was last used, so you can sign the others out.",
            "Your orders: the email address, any phone number, the addresses and the items of each one, so you can follow it.",
            "The addresses you save, your wishlist and your cart.",
            "The reviews you write, under your first name and initial.",
            "Your email address for the newsletter, until you unsubscribe.",
            "The messages you send through the contact form.",
          ],
        },
      ],
    },
    {
      id: "cookies",
      title: "Cookies",
      blocks: [
        { kind: "paragraph", text: "Every cookie the shop sets is needed for it to work. None is for advertising or analytics." },
        {
          kind: "list",
          style: "bullets",
          items: [
            `Your session, so you stay signed in: kept for ${cookieDays(COOKIE_MAX_AGE.session)}.`,
            `Your cart, so it waits for you: kept for ${cookieDays(COOKIE_MAX_AGE.cart)}.`,
            `Where your cart is estimated to and the shipping you picked, so the cart and checkout agree: kept for ${cookieDays(COOKIE_MAX_AGE.cartQuote)}.`,
            `Your wishlist, before you sign in: kept for ${cookieDays(COOKIE_MAX_AGE.wishlist)}.`,
            `The order you just placed, so its confirmation opens without an account: kept for ${cookieDays(COOKIE_MAX_AGE.orderConfirmation)}.`,
          ],
        },
      ],
    },
    {
      id: "what-we-do-not-do",
      title: "What we do not do",
      blocks: [
        {
          kind: "list",
          style: "bullets",
          items: [
            "Sell or share your details.",
            "Run advertising, analytics or tracking scripts.",
            "Store card numbers. When card payments are switched on, you pay on Stripe’s own page.",
          ],
        },
      ],
    },
    {
      id: "your-choices",
      title: "Your choices",
      blocks: [
        { kind: "paragraph", text: "Sign out of every other device, delete saved addresses and change your details in your account. Leave the newsletter with one click. For anything else, write to us." },
        {
          kind: "links",
          links: [
            { label: "Account settings", href: routes.accountSettings() },
            { label: "Contact the studio", href: routes.contact() },
          ],
        },
      ],
    },
    demoSection(`${STORE.demoNotice} What you enter stays in this demo’s own database, so made-up details work as well as real ones.`),
  ];
}

function termsSections(): PolicySection[] {
  return [
    {
      id: "who-we-are",
      title: "Who we are",
      blocks: [
        { kind: "paragraph", text: `${STORE.name} is run by ${STORE.legalName}, a small studio in ${STORE.studio.district}, ${STORE.studio.city}. You can write to us at ${STORE.supportEmail}.` },
      ],
    },
    {
      id: "orders",
      title: "Orders",
      blocks: [
        { kind: "paragraph", text: "Placing an order is an offer to buy. It is accepted when we confirm it by email, and the confirmation lists what you bought and what you paid." },
      ],
    },
    {
      id: "prices-and-tax",
      title: "Prices and tax",
      blocks: [
        { kind: "paragraph", text: `Prices are in ${STORE.currency} and exclude tax. Checkout adds the estimated tax for your address and the shipping you choose, and shows the total before you pay.` },
      ],
    },
    {
      id: "payment",
      title: "Payment",
      blocks: [
        { kind: "paragraph", text: "Checkout states the payment in use. The demo payment asks for no card details and moves no money. Stripe in test mode only accepts test cards." },
      ],
    },
    {
      id: "delivery-returns-and-warranty",
      title: "Delivery, returns and warranty",
      blocks: [
        { kind: "paragraph", text: `Shipping methods, prices and times are on the shipping sheet. You have ${POLICIES.returnWindowDays} days to return a piece, and every product has a ${POLICIES.warrantyYears}-year warranty.` },
        {
          kind: "links",
          links: [
            { label: "Shipping", href: routes.policy("shipping") },
            { label: "Returns and warranty", href: routes.policy("returns") },
          ],
        },
      ],
    },
    {
      id: "changes",
      title: "Changes to these terms",
      blocks: [
        { kind: "paragraph", text: "We update these terms when the shop changes, and the date at the top shows the last change. The terms that applied when you ordered stay with your order." },
      ],
    },
    demoSection("No sale takes place here. An order is confirmed so you can follow it, but it is never fulfilled or charged."),
  ];
}

/** The numbered sections of one sheet. */
export function buildPolicySections(slug: PolicySlug, facts: HelpFacts): PolicySection[] {
  switch (slug) {
    case "shipping":
      return shippingSections(facts);
    case "returns":
      return returnsSections();
    case "privacy":
      return privacySections();
    case "terms":
      return termsSections();
  }
}
