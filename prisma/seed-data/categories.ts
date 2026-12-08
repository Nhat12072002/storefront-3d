/**
 * Top-level categories from docs/CATALOG-PLAN.md, in menu order. Slugs and names are binding.
 * Each category picture is the editorial image "category-<slug>" (src/config/editorial-images.ts).
 */
import type { EditorialImageId } from "@/config/editorial-images";

export type CategorySlug = "headphones" | "earbuds" | "speakers" | "hi-fi" | "accessories";

export type SeedCategory = {
  slug: CategorySlug;
  name: string;
  description: string;
  image: EditorialImageId;
};

export const CATEGORIES: readonly SeedCategory[] = [
  {
    slug: "headphones",
    name: "Headphones",
    description:
      "Over-ear headphones: wireless pairs with noise cancelling for travel, and wired open-back and " +
      "closed-back pairs for the desk and the studio.",
    image: "category-headphones",
  },
  {
    slug: "earbuds",
    name: "Earbuds",
    description:
      "True-wireless earbuds with charging cases, from small everyday pairs to sport and audiophile models.",
    image: "category-earbuds",
  },
  {
    slug: "speakers",
    name: "Speakers",
    description:
      "Bookshelf and floorstanding speakers, soundbars, a tabletop radio and portable speakers that run " +
      "on a battery.",
    image: "category-speakers",
  },
  {
    slug: "hi-fi",
    name: "Turntables & Hi-Fi",
    description:
      "Belt-drive and direct-drive turntables, transistor and valve amplifiers, and a desktop DAC for " +
      "headphones.",
    image: "category-hi-fi",
  },
  {
    slug: "accessories",
    name: "Accessories",
    description: "Headphone stands for the desk and hard cases for travel.",
    image: "category-accessories",
  },
];
