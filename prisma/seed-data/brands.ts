/**
 * Brands from docs/CATALOG-PLAN.md. Slugs, names and origins are binding; the descriptions are ours.
 * `skuCode` is the brand segment of a SKU.
 */
export type BrandSlug = "sotto" | "nordhavn" | "okuri" | "calder" | "halde";

export type SeedBrand = {
  slug: BrandSlug;
  name: string;
  origin: string;
  skuCode: string;
  description: string;
};

export const BRANDS: readonly SeedBrand[] = [
  {
    slug: "sotto",
    name: "Sotto",
    origin: "Copenhagen, Denmark",
    skuCode: "SOT",
    description:
      "Sotto is our house line: headphones, earbuds and desktop audio designed in Copenhagen. " +
      "The products share metal housings, physical controls and parts you can replace yourself.",
  },
  {
    slug: "nordhavn",
    name: "Nordhavn",
    origin: "Aarhus, Denmark",
    skuCode: "NOR",
    description:
      "Nordhavn builds loudspeakers and soundbars in Aarhus. Most models have the amplifier built in, " +
      "so a turntable or a television plugs straight into the speaker.",
  },
  {
    slug: "okuri",
    name: "Okuri",
    origin: "Kyoto, Japan",
    skuCode: "OKU",
    description:
      "Okuri is a small workshop in Kyoto that makes turntables and amplifiers. Its valve amplifiers are " +
      "wired by hand, and its turntables ship with the cartridge fitted and aligned.",
  },
  {
    slug: "calder",
    name: "Calder",
    origin: "Portland, USA",
    skuCode: "CAL",
    description:
      "Calder makes travel headphones and portable speakers in Portland, Oregon. The range is built for " +
      "bags and bad weather: folding hinges, sealed housings and batteries that last a long weekend.",
  },
  {
    slug: "halde",
    name: "Halde",
    origin: "Stuttgart, Germany",
    skuCode: "HAL",
    description:
      "Halde makes headphone stands, travel cases and everyday headphones in Stuttgart. The stands are " +
      "steel, aluminium and wood, and arrive in one piece with nothing to assemble.",
  },
];
