/**
 * The questions and answers page, as data. Answers are plain sentences built from the store's facts:
 * the page renders them, and the FAQPage structured data reads the same text, so the two never drift.
 */
import { routes } from "@/config/routes";
import { POLICIES, SHIPPING_COUNTRIES, STORE } from "@/config/store";

import {
  deliveryLine,
  joinWords,
  priceLine,
  shippingCountryNames,
  type ContentLink,
  type HelpFacts,
} from "./facts";

/** A paragraph, or a short list of lines (one per shipping method, say). */
export type FaqAnswerPart = string | { items: readonly string[] };

export interface FaqEntry {
  /** Anchor id of the question, unique on the page. */
  id: string;
  question: string;
  /** Plain text, in reading order. */
  answer: readonly FaqAnswerPart[];
  /** Where to go next, shown under the answer. */
  links?: readonly ContentLink[];
}

export interface FaqGroup {
  /** Anchor id of the group, unique on the page. */
  id: string;
  title: string;
  entries: readonly FaqEntry[];
}

function ordersAndDelivery({ shippingMethods }: HelpFacts): FaqGroup {
  return {
    id: "orders-and-delivery",
    title: "Orders and delivery",
    entries: [
      {
        id: "where-do-you-ship",
        question: "Where do you ship?",
        answer: [
          `To ${SHIPPING_COUNTRIES.length} countries: ${joinWords(shippingCountryNames())}.`,
          "Checkout only offers the methods that reach the address you enter.",
        ],
        links: [{ label: "Shipping policy", href: routes.policy("shipping") }],
      },
      {
        id: "what-does-shipping-cost",
        question: "What does shipping cost?",
        answer: shippingMethods.length > 0 ? [{ items: shippingMethods.map(priceLine) }] : [],
        links: [{ label: "Methods and prices", href: `${routes.policy("shipping")}#methods-and-prices` }],
      },
      {
        id: "how-long-does-delivery-take",
        question: "How long does delivery take?",
        answer: [
          ...(shippingMethods.length > 0 ? [{ items: shippingMethods.map(deliveryLine) }] : []),
          "Days are counted from the day the order is paid. Every method is tracked.",
        ],
      },
      {
        id: "how-do-i-track-my-order",
        question: "How do I track my order?",
        answer: [
          "Enter the order number from your confirmation email and the email address you ordered with. The tracking page shows where the order is and, once it ships, the carrier and the tracking number.",
          "Ordered while signed in? Every order is also in your account.",
        ],
        links: [
          { label: "Track an order", href: routes.trackOrder() },
          { label: "Your orders", href: routes.accountOrders() },
        ],
      },
      {
        id: "can-i-cancel-an-order",
        question: "Can I change or cancel an order?",
        answer: [
          "Signed in, you can cancel an order from your account until it is packed.",
          "Guest orders, changes and anything already packed go through the studio: write to us with the order number.",
        ],
        links: [{ label: "Write about an order", href: `${routes.contact()}?topic=order` }],
      },
      {
        id: "what-currency-are-prices-in",
        question: "What currency are prices in?",
        answer: [
          `Every price is in ${STORE.currency} and excludes tax. Checkout adds the estimated tax for your address before you pay; shipping is not taxed.`,
        ],
      },
    ],
  };
}

function returnsAndWarranty(): FaqGroup {
  const startReturn: ContentLink = { label: "Start a return", href: `${routes.contact()}?topic=returns` };
  return {
    id: "returns-and-warranty",
    title: "Returns and warranty",
    entries: [
      {
        id: "how-long-do-i-have-to-return",
        question: "How long do I have to send something back?",
        answer: [
          `${POLICIES.returnWindowDays} days from the day it arrives, for any reason. Send it back unused, complete and in its box.`,
        ],
        links: [{ label: "Returns and warranty", href: routes.policy("returns") }],
      },
      {
        id: "how-do-i-start-a-return",
        question: "How do I start a return?",
        answer: [
          "Write to the studio with the order number and what you are sending back. We reply with the address and a prepaid label.",
        ],
        links: [startReturn],
      },
      {
        id: "when-do-i-get-my-refund",
        question: "When do I get my refund?",
        answer: [
          "As soon as the piece is back at the studio and checked. The refund goes to the payment method you used.",
        ],
      },
      {
        id: "what-does-the-warranty-cover",
        question: "What does the warranty cover?",
        answer: [
          `Every product has a ${POLICIES.warrantyYears}-year warranty against faults in materials and workmanship, counted from delivery. We repair it, replace it, or refund it when neither is possible.`,
          "It does not cover wear, such as ear cushions and tips, or damage from a fall.",
        ],
      },
      {
        id: "something-arrived-damaged",
        question: "Something arrived damaged. What now?",
        answer: [
          "Write to us with the order number and a photo. We send a replacement or refund it in full, shipping included, and collect the damaged piece at our cost.",
        ],
        links: [startReturn],
      },
    ],
  };
}

function productsAndSound(): FaqGroup {
  return {
    id: "products-and-sound",
    title: "Products and sound",
    entries: [
      {
        id: "how-do-you-choose",
        question: "How do you choose what to stock?",
        answer: [
          "Every piece plays in our listening room before it gets a page, then lives on our desks for a month. What stays is what you see in the shop.",
        ],
        links: [{ label: "How the studio works", href: routes.about() }],
      },
      {
        id: "can-you-help-me-choose",
        question: "Can you help me choose?",
        answer: [
          "Yes. Tell us what you listen to, where, and what you use now. We answer with two or three pieces and the reasons for each.",
        ],
        links: [{ label: "Ask for advice", href: `${routes.contact()}?topic=product` }],
      },
      {
        id: "where-do-the-figures-come-from",
        question: "Where do the figures on product pages come from?",
        answer: [
          "From each maker’s spec sheet, checked on our bench: drivers, battery life, weight and size. They are figures, not adjectives, so two products compare line by line.",
        ],
      },
      {
        id: "who-makes-the-pieces",
        question: "Who makes the pieces?",
        answer: [
          `Independent makers, each named on the studio page with the city they work in, and ${STORE.name}, our own house line.`,
        ],
        links: [{ label: "Meet the makers", href: `${routes.about()}#makers` }],
      },
    ],
  };
}

function accountAndPrivacy(): FaqGroup {
  return {
    id: "account-and-privacy",
    title: "Account and privacy",
    entries: [
      {
        id: "do-i-need-an-account",
        question: "Do I need an account to order?",
        answer: [
          "No. You can check out as a guest and follow the order with its number and email. An account keeps every order, your addresses and your wishlist in one place.",
        ],
        links: [{ label: "Create an account", href: routes.signUp() }],
      },
      {
        id: "i-forgot-my-password",
        question: "I forgot my password.",
        answer: [
          "Ask for a reset link on the sign-in page. We email a link to choose a new password; it works once, for a short time.",
        ],
        links: [{ label: "Reset your password", href: routes.forgotPassword() }],
      },
      {
        id: "what-do-you-keep-about-me",
        question: "What do you keep about me?",
        answer: [
          "What an order needs: your name, email address, delivery address and the order itself. With an account, also your saved addresses and wishlist. We do not sell data, and the shop runs no advertising or analytics scripts.",
        ],
        links: [{ label: "Privacy policy", href: routes.policy("privacy") }],
      },
      {
        id: "how-do-i-leave-the-newsletter",
        question: "How do I leave the newsletter?",
        answer: [
          "Every letter ends with an unsubscribe link. One click and you are off the list.",
          "This demo sends no letters, so an address on the list receives nothing.",
        ],
      },
    ],
  };
}

function theDemoStore(): FaqGroup {
  return {
    id: "the-demo-store",
    title: "The demo store",
    entries: [
      {
        id: "is-this-a-real-shop",
        question: "Is this a real shop?",
        answer: [
          STORE.demoNotice,
          `${STORE.name} shows a complete storefront at work: browse, fill a cart, check out and follow the order, without a real purchase.`,
        ],
      },
      {
        id: "will-i-be-charged",
        question: "Will I be charged if I place an order?",
        answer: [
          "No. Checkout says which payment it uses. The demo payment asks for no card details and moves no money; Stripe in test mode only accepts test cards.",
        ],
      },
      {
        id: "will-my-order-arrive",
        question: "Will my order arrive?",
        answer: [
          "No. Orders are stored so you can follow them on the tracking page and in your account, but nothing is packed or sent.",
        ],
        links: [{ label: "Track an order", href: routes.trackOrder() }],
      },
      {
        id: "are-the-products-real",
        question: "Are the products and reviews real?",
        answer: [
          "No. The makers, products, prices and reviews are written for the demo, and every product picture is rendered from a 3D model of the piece.",
        ],
      },
    ],
  };
}

/** Every group in reading order: ordering first, then after the order, the pieces, the account, the demo. */
export function buildFaqGroups(facts: HelpFacts): FaqGroup[] {
  const groups = [ordersAndDelivery(facts), returnsAndWarranty(), productsAndSound(), accountAndPrivacy(), theDemoStore()];
  // Without shipping methods (an empty table) the price answer has nothing to say: leave it out.
  return groups.map((group) => ({ ...group, entries: group.entries.filter((entry) => entry.answer.length > 0) }));
}

/** Total number of questions on the page. */
export function countFaqEntries(groups: readonly FaqGroup[]): number {
  return groups.reduce((sum, group) => sum + group.entries.length, 0);
}

/** One answer as a single line of text, for structured data. */
export function answerText(entry: FaqEntry): string {
  return entry.answer.map((part) => (typeof part === "string" ? part : part.items.join(" "))).join(" ");
}
