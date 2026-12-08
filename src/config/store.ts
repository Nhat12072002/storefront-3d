/**
 * Store-wide constants. Single source of truth for brand facts that appear in copy,
 * metadata, emails and business rules. SOTTO is a fictional demo retailer.
 */
export const STORE = {
  name: "SOTTO",
  legalName: "Sotto Audio",
  /** One-line description used for metadata and the footer. */
  description:
    "Headphones, speakers and turntables from independent makers, chosen and tested in our listening room.",
  /** Short line under the wordmark. */
  tagline: "Sound, kept close.",
  locale: "en-US",
  currency: "USD",
  orderNumberPrefix: "SOT",
  supportEmail: "hello@sotto.example",
  /** Street-level contact details are intentionally vague: this is a demo store. */
  studio: {
    district: "Vesterbro",
    city: "Copenhagen",
    hours: "Mon–Fri, 9:00–17:00 CET",
  },
  /**
   * Social profiles. `null` hides the link (the demo has no real accounts).
   * Set real URLs here to show the icons in the footer.
   */
  social: {
    instagram: null,
    youtube: null,
    spotify: null,
  } as Record<"instagram" | "youtube" | "spotify", string | null>,
  /** Shown in the footer and on checkout so nobody mistakes the demo for a live shop. */
  demoNotice: "Demo storefront — products, prices and reviews are fictional and no orders are fulfilled.",
} as const;

/** Commercial policies referenced by copy, the cart and policy pages. Keep copy in sync by importing these. */
export const POLICIES = {
  /** Standard shipping is free at or above this discounted subtotal (cents). Mirrors the seeded ShippingMethod.freeOver. */
  freeShippingThresholdCents: 15_000,
  returnWindowDays: 30,
  warrantyYears: 2,
  /** A product counts as a "new arrival" for this many days after publishedAt. */
  newArrivalDays: 60,
  /** Maximum units of one variant per cart line. */
  maxQuantityPerLine: 10,
} as const;

/** Countries the store ships to (ISO 3166-1 alpha-2) with display names. */
export const SHIPPING_COUNTRIES = [
  { code: "US", name: "United States" },
  { code: "CA", name: "Canada" },
  { code: "GB", name: "United Kingdom" },
  { code: "DE", name: "Germany" },
  { code: "FR", name: "France" },
  { code: "NL", name: "Netherlands" },
  { code: "DK", name: "Denmark" },
  { code: "SE", name: "Sweden" },
  { code: "AU", name: "Australia" },
  { code: "JP", name: "Japan" },
  { code: "SG", name: "Singapore" },
  { code: "VN", name: "Vietnam" },
] as const;

export type ShippingCountryCode = (typeof SHIPPING_COUNTRIES)[number]["code"];

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
