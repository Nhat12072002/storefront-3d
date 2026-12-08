import { ACCESSORY_REVIEWS } from "./accessories";
import { EARBUD_REVIEWS } from "./earbuds";
import { HEADPHONE_REVIEWS } from "./headphones";
import { HIFI_REVIEWS } from "./hifi";
import { SPEAKER_REVIEWS } from "./speakers";
import type { SeedReviewText, SeedReviewTexts } from "./types";

export type { SeedReviewText, SeedReviewTexts } from "./types";

export const REVIEW_TEXTS: SeedReviewTexts = {
  ...HEADPHONE_REVIEWS,
  ...EARBUD_REVIEWS,
  ...SPEAKER_REVIEWS,
  ...HIFI_REVIEWS,
  ...ACCESSORY_REVIEWS,
};

/** The demo customer reviewed the headphones of their first order, and left the stand unreviewed to try the form. */
export const DEMO_CUSTOMER_REVIEW: { productSlug: string; daysAfterDelivery: number; text: SeedReviewText } = {
  productSlug: "sotto-one",
  daysAfterDelivery: 9,
  text: {
    rating: 5,
    title: "Calm on the subway, honest in the studio",
    body: "I edit audio for a living and wanted one pair for the commute and the studio. On the cable they are honest enough for rough mixes, and with noise cancelling on, the subway fades away. The leather pads stay comfortable all day.",
  },
};

/**
 * A review a moderator turned down: it is about the courier, not the product. It gives the admin's
 * review list an example of the REJECTED status.
 */
export const REJECTED_REVIEW: { productSlug: string; text: SeedReviewText } = {
  productSlug: "calder-can",
  text: {
    rating: 1,
    title: "Courier left it outside",
    body: "The courier left the parcel on the doorstep in the rain without ringing the bell. I have not tried the speaker yet.",
  },
};
