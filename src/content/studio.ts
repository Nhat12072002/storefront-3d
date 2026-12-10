/**
 * Copy of the studio page (/about): what SOTTO is and how a piece gets into the shop. The figures and
 * the makers on that page come from the catalogue; this file holds the words around them.
 */
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";

import type { ContentLink } from "./facts";

export const STUDIO_HERO = {
  /** The display line, one entry per visual line. */
  lines: ["Heard", "first."],
  lead: `${STORE.name} is a small studio in ${STORE.studio.district}, ${STORE.studio.city}. We choose headphones, speakers and turntables from independent makers, measure them, and live with them for a month before they reach the shop.`,
} as const;

export interface StudioPrinciple {
  title: string;
  body: string;
}

export const STUDIO_PRINCIPLES_INTRO = {
  title: "Four rules decide what we stock.",
  intro: "A small range is a choice. It leaves time to hear each piece properly, and nothing in the shop is there to fill a shelf.",
} as const;

export const STUDIO_PRINCIPLES: readonly StudioPrinciple[] = [
  {
    title: "Heard before it is listed",
    body: "Every piece plays in our listening room before it gets a page. If it does not hold up against what we already stock, it goes back to the maker.",
  },
  {
    title: "Figures, not adjectives",
    body: "Drivers, battery, weight and size are checked on our bench and printed as numbers, so two pieces compare line by line.",
  },
  {
    title: "Lived with for a month",
    body: "Pieces go home with us. Comfort in the third hour, the cable after a fortnight, the battery after a month: what a listening test cannot show.",
  },
  {
    title: "Made by people we can name",
    body: "We buy from independent workshops and name each one, with the city it works in. You will find them all further down.",
  },
];

export const STUDIO_FIGURES_INTRO = {
  title: "A small range, counted.",
  intro: "Read from the shop as it stands today, so the numbers move when the range does.",
} as const;

export interface ProcessStep {
  title: string;
  /** When the step happens, as a short mono label. */
  when: string;
  body: string;
  link?: ContentLink;
}

export const STUDIO_PROCESS_INTRO = {
  title: "From a maker’s bench to your desk.",
  intro: "Four steps, in this order. Each one has to pass before the next begins, and most samples stop at the first.",
} as const;

export const STUDIO_PROCESS: readonly ProcessStep[] = [
  {
    title: "Listen",
    when: "Day one",
    body: "We play the sample against the pieces we already stock, with recordings we know too well. Most stop here.",
  },
  {
    title: "Measure",
    when: "Week one",
    body: "Weight, battery, fit and noise go on the bench, and the maker’s figures are checked against ours.",
  },
  {
    title: "Live with",
    when: "A month",
    body: "It goes home with one of us: on the commute, at the desk, late into the evening. Comfort and battery show up here.",
  },
  {
    title: "Ship",
    when: "Then",
    body: "What stays gets its page, its figures and its pictures. This is where the demo stops: orders are recorded, never packed or sent.",
    link: { label: "The shipping policy", href: routes.policy("shipping") },
  },
];

export const STUDIO_MAKERS_INTRO = {
  intro: "We buy from independent makers and say where each one works. Every name opens their pieces in the shop.",
} as const;

export const STUDIO_ROOM = {
  quote: "If we would not keep it on our own desk, it is not in the shop.",
  body: `A listening room in ${STORE.studio.district}: two desks, a measuring bench and shelves of samples. Everything in the shop was heard here first.`,
} as const;

export const STUDIO_NEXT = {
  title: "Start with what we kept.",
  intro: "Browse the range, or tell us what you listen to and we will suggest two or three pieces.",
  shop: { label: "Shop the range", href: routes.shop() },
  ask: { label: "Ask the studio", href: `${routes.contact()}?topic=product` },
} as const;
