/**
 * Curated collections from docs/CATALOG-PLAN.md. Slugs, names and product lists are binding, and the
 * products keep the order of the plan. Each cover is the editorial image "collection-<slug>".
 */
import type { EditorialImageId } from "@/config/editorial-images";

export type SeedCollection = {
  slug: string;
  name: string;
  description: string;
  image: EditorialImageId;
  /** Shown in the homepage "Featured collections" row. */
  isFeatured: boolean;
  productSlugs: readonly string[];
};

export const COLLECTIONS: readonly SeedCollection[] = [
  {
    slug: "studio-reference",
    name: "Studio Reference",
    description:
      "Neutral headphones, monitors and electronics for mixing, editing and close listening. " +
      "Nothing here adds bass or sparkle of its own.",
    image: "collection-studio-reference",
    isFeatured: true,
    productSlugs: ["sotto-one-open", "sotto-studio", "nordhavn-m1", "sotto-link", "okuri-shizuku"],
  },
  {
    slug: "travel-light",
    name: "Travel Light",
    description:
      "Wireless headphones, earbuds and speakers that pack small and run for days on a charge, " +
      "with a hard case to carry them in.",
    image: "collection-travel-light",
    isFeatured: true,
    productSlugs: ["sotto-one", "calder-drift", "sotto-bud", "calder-pip", "calder-can", "halde-case"],
  },
  {
    slug: "analog-evening",
    name: "Analog Evening",
    description:
      "Turntables, amplifiers, wooden speakers and a pair of walnut headphones for playing records at home.",
    image: "collection-analog-evening",
    isFeatured: true,
    productSlugs: ["okuri-tt1", "okuri-ttd", "okuri-hikari", "okuri-a1", "nordhavn-b2", "okuri-kumo"],
  },
  {
    slug: "small-rooms",
    name: "Small Rooms",
    description: "Speakers and desktop audio sized for desks, shelves and apartments.",
    image: "collection-small-rooms",
    isFeatured: false,
    productSlugs: [
      "sotto-radio",
      "nordhavn-line",
      "nordhavn-b2",
      "calder-lantern",
      "sotto-link",
      "sotto-bud-lite",
    ],
  },
];
