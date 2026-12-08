/**
 * Accessories (category "accessories"): headphone stands and a travel case. 3D families
 * "headphone-stand" and "carry-case". Identifiers, colours, options, prices and model params follow
 * docs/CATALOG-PLAN.md.
 */
import type { SeedProduct } from "./types";

/** Colour of the cork base the Arc stands on, the same in every colourway. */
const CORK = "#b89a72";

export const ACCESSORIES: readonly SeedProduct[] = [
  {
    slug: "halde-arc",
    name: "Halde Arc Stand",
    brand: "halde",
    category: "accessories",
    skuCode: "ARC",
    tagline: "A headphone stand bent from one strip of walnut, steel or aluminium.",
    description: [
      "The Halde Arc is one strip of material bent into a curve that rises from the desk and turns back on " +
        "itself to hold the headband. There are no joints, screws or glue in the load path, so it does not " +
        "wobble and has nothing to work loose.",
      "The walnut version is laminated from thin veneers and bent in a mould, the black version is " +
        "powder-coated steel, and the aluminium version is anodised and brushed. All three have a leather pad " +
        "where the headband rests and a cork base that keeps them from sliding.",
      "The arc is 270 mm tall and holds every over-ear headphone we sell with room for the cups to hang free. " +
        "It weighs 480 g in walnut, 520 g in aluminium and 900 g in steel.",
    ],
    priceCents: 8_900,
    publishedDaysAgo: 520,
    demand: 2.2,
    secondUnitChance: 0.08,
    materials: "Laminated walnut, powder-coated steel or anodised aluminium; leather pad; cork base",
    dimensions: "270 × 130 × 120 mm",
    weightGrams: 480,
    specs: [
      { group: "Build", label: "Material", value: "Laminated walnut, powder-coated steel or anodised aluminium" },
      { group: "Build", label: "Height", value: "270 mm" },
      { group: "Build", label: "Base", value: "Cork, 130 × 120 mm" },
      { group: "Build", label: "Headband rest", value: "Vegetable-tanned leather" },
      { group: "Build", label: "Weight", value: "Walnut 480 g, aluminium 520 g, steel 900 g" },
      { group: "Fit", label: "Headphones", value: "Over-ear pairs with a headband up to 60 mm wide" },
      { group: "In the box", label: "Included", value: "The stand, ready to use" },
    ],
    highlights: [
      "Bent from one strip, with no joints to wobble",
      "Walnut, steel or aluminium",
      "Leather pad protects the headband",
      "Cork base that does not slide",
      "Nothing to assemble",
    ],
    faqs: [
      {
        question: "Will it fit my headphones?",
        answer:
          "It holds over-ear headphones with a headband up to 60 mm wide. That covers every pair we sell, " +
          "including the Okuri Kumo with its suspension strap.",
      },
      {
        question: "Is the walnut solid wood?",
        answer:
          "It is laminated from walnut veneers, which is what lets it bend into an arc. Solid walnut would split " +
          "along the grain at this thickness.",
      },
      {
        question: "Will the steel version scratch my desk?",
        answer: "No. Only the cork base touches the desk.",
      },
      {
        question: "Can it hold two pairs?",
        answer: "No, it is made for one pair.",
      },
    ],
    tags: ["headphone stand", "desk", "wood", "accessories"],
    seoTitle: "Halde Arc headphone stand",
    seoDescription:
      "Headphone stand bent from one strip of laminated walnut, powder-coated steel or anodised aluminium, " +
      "with a leather pad and a cork base.",
    colorways: [
      { key: "walnut", bodyFinish: "wood", accent: [CORK, "matte"], soft: ["#3a2a20", "leather"] },
      { key: "black", bodyFinish: "matte", accent: [CORK, "matte"], soft: ["#1d1d1e", "leather"] },
      { key: "aluminium", bodyFinish: "brushed-metal", accent: [CORK, "matte"], soft: ["#3a2a20", "leather"] },
    ],
    model: { family: "headphone-stand", params: { style: "arc" } },
  },
  {
    slug: "halde-post",
    name: "Halde Post Stand",
    brand: "halde",
    category: "accessories",
    skuCode: "POST",
    tagline: "A weighted headphone stand with a steel post and a leather saddle, in two heights.",
    description: [
      "The Halde Post is a steel post on a 1.1 kg cast-iron base, heavy enough that you can lift your " +
        "headphones off with one hand without the stand coming with them.",
      "At the top is a saddle wrapped in leather and shaped like the inside of a headband, so the padding " +
        "rests on a curve instead of a ridge. A hook halfway down the post holds the cable.",
      "Choose 24 cm for most headphones on a desk, or 30 cm to keep the cups well clear of a keyboard or to " +
        "hold an unusually tall pair. Both heights come in black or a stone powder coat, with felt underneath.",
    ],
    priceCents: 6_900,
    publishedDaysAgo: 480,
    demand: 2,
    secondUnitChance: 0.06,
    materials: "Powder-coated steel post, cast-iron base, leather-wrapped saddle, felt underside",
    dimensions: "240 mm or 300 mm tall, base 110 mm diameter",
    weightGrams: 1_400,
    specs: [
      { group: "Build", label: "Height", value: "24 cm or 30 cm" },
      { group: "Build", label: "Base", value: "Cast iron, 110 mm diameter, 1.1 kg, felt underside" },
      { group: "Build", label: "Saddle", value: "Leather-wrapped, shaped like a headband" },
      { group: "Build", label: "Cable hook", value: "Halfway down the post" },
      { group: "Build", label: "Weight", value: "1.4 kg (24 cm), 1.5 kg (30 cm)" },
      { group: "In the box", label: "Included", value: "The stand, ready to use" },
    ],
    highlights: [
      "1.1 kg cast-iron base",
      "Leather saddle shaped like a headband",
      "Cable hook on the post",
      "24 cm and 30 cm heights",
      "Felt underside protects the desk",
    ],
    faqs: [
      {
        question: "Which height should I choose?",
        answer:
          "24 cm suits most headphones on a desk. Choose 30 cm for a large pair, or when you want the cups well " +
          "clear of a keyboard.",
      },
      {
        question: "Will it tip over?",
        answer: "No. With 1.1 kg in a 110 mm base it stays put when you lift headphones off with one hand.",
      },
      {
        question: "Can I hang two pairs?",
        answer:
          "It is made for one pair. The cable hook takes a light second pair, but the two will touch.",
      },
    ],
    tags: ["headphone stand", "desk", "accessories"],
    seoTitle: "Halde Post weighted headphone stand",
    seoDescription:
      "Weighted headphone stand with a cast-iron base, a leather saddle and a cable hook, 24 cm or 30 cm tall, " +
      "in Black or Stone.",
    colorways: [
      { key: "black", bodyFinish: "matte", accent: ["#2e2e30", "matte"], soft: ["#1d1d1e", "leather"] },
      { key: "stone", bodyFinish: "matte", accent: ["#8d9094", "matte"], soft: ["#8f7a62", "leather"] },
    ],
    option: {
      kind: "size",
      values: [
        { label: "24 cm", skuCode: "24" },
        { label: "30 cm", skuCode: "30", priceCents: 7_900 },
      ],
    },
    model: { family: "headphone-stand", params: { style: "post" } },
  },
  {
    slug: "halde-hook",
    name: "Halde Desk Hook",
    brand: "halde",
    category: "accessories",
    skuCode: "HOOK",
    tagline: "An under-desk headphone hook that clamps on without tools.",
    description: [
      "The Halde Desk Hook clamps to the edge of a desk and keeps headphones underneath it, off the work " +
        "surface and out of the way. The clamp fits desktops from 12 to 40 mm thick and tightens with a thumb " +
        "wheel, so nothing is drilled or glued.",
      "The hook swivels all the way round, so it can lie flush with the desk edge when empty and turn out " +
        "when you reach for your headphones. A silicone liner protects the headband and stops it sliding off.",
      "It holds up to 1.5 kg, which is a pair of headphones with plenty to spare. A second, smaller notch " +
        "holds the cable.",
    ],
    priceCents: 2_900,
    publishedDaysAgo: 370,
    demand: 2.2,
    secondUnitChance: 0.12,
    materials: "Aluminium, anodised or powder-coated black; steel clamp screw; silicone liner",
    dimensions: "85 × 45 × 95 mm",
    weightGrams: 120,
    specs: [
      { group: "Build", label: "Material", value: "Aluminium, anodised or powder-coated black" },
      { group: "Build", label: "Clamp", value: "Desks 12–40 mm thick, thumb wheel" },
      { group: "Build", label: "Load", value: "Up to 1.5 kg" },
      { group: "Build", label: "Rotation", value: "Swivels 360°" },
      { group: "Build", label: "Liner", value: "Silicone" },
      { group: "In the box", label: "Included", value: "Hook with clamp" },
    ],
    highlights: [
      "Clamps on: no drilling, no glue",
      "Fits desks 12–40 mm thick",
      "Swivels flat when not in use",
      "Silicone liner protects the headband",
      "Holds up to 1.5 kg",
    ],
    faqs: [
      {
        question: "Will it mark my desk?",
        answer:
          "The clamp pads are rubber and spread the pressure. On soft woods, tighten it only until it stops moving.",
      },
      {
        question: "Does it fit a glass desk?",
        answer: "Yes, when the glass is between 12 and 40 mm thick. Tighten it gently.",
      },
      {
        question: "Can I screw it to the desk instead?",
        answer: "No. It mounts with the clamp only.",
      },
    ],
    tags: ["headphone hook", "desk", "accessories"],
    seoTitle: "Halde Desk Hook under-desk headphone hook",
    seoDescription:
      "Under-desk headphone hook that clamps to desks 12–40 mm thick, swivels 360° and holds up to 1.5 kg. " +
      "In Black or Aluminium.",
    colorways: [
      { key: "black", bodyFinish: "matte", accent: ["#55575a", "brushed-metal"], soft: ["#1d1d1e", "leather"] },
      {
        key: "aluminium",
        bodyFinish: "brushed-metal",
        accent: ["#55575a", "brushed-metal"],
        soft: ["#2e2e30", "leather"],
      },
    ],
    model: { family: "headphone-stand", params: { style: "hook" } },
    stockExceptions: [
      { colorKey: "black", quantity: 0 },
      { colorKey: "aluminium", quantity: 0 },
    ],
  },
  {
    slug: "halde-case",
    name: "Halde Hard Case",
    brand: "halde",
    category: "accessories",
    skuCode: "CASE",
    tagline: "A hard travel case for over-ear headphones, in Standard and Large sizes.",
    description: [
      "The Halde Hard Case is a moulded shell covered in ripstop nylon, stiff enough to protect headphones " +
        "under a pile of luggage and light enough that you forget it is in the bag. Inside, a microfibre " +
        "lining protects the cups, and a mesh pocket in the lid holds cables and a charger.",
      "The Standard size fits headphones that fold or whose cups turn flat, such as the Sotto One, Sotto " +
        "Studio, Calder Drift and Halde Atelier. The Large size has a deeper shell for pairs with deep cups or " +
        "a fixed frame, including the Okuri Kumo.",
      "A two-way metal zip runs round the case, and a loop on the side clips to a bag strap. The shell springs " +
        "back after being pressed, and the nylon wipes clean.",
    ],
    priceCents: 5_900,
    publishedDaysAgo: 350,
    demand: 3.5,
    secondUnitChance: 0.03,
    materials: "Moulded EVA shell, ripstop nylon cover, microfibre lining, metal two-way zip",
    dimensions: "Standard 215 × 190 × 85 mm; Large 240 × 215 × 115 mm (outside)",
    weightGrams: 230,
    specs: [
      { group: "Build", label: "Shell", value: "Moulded EVA with a ripstop nylon cover" },
      { group: "Build", label: "Lining", value: "Microfibre, mesh pocket in the lid" },
      { group: "Build", label: "Zip", value: "Metal, two-way" },
      { group: "Build", label: "Weight", value: "230 g (Standard), 290 g (Large)" },
      { group: "Fit", label: "Inside, Standard", value: "200 × 175 × 70 mm" },
      { group: "Fit", label: "Inside, Large", value: "225 × 200 × 100 mm" },
      { group: "In the box", label: "Included", value: "Case with a clip-on carry loop" },
    ],
    highlights: [
      "Moulded shell under ripstop nylon",
      "Microfibre lining and a mesh cable pocket",
      "Two-way metal zip",
      "Standard and Large sizes",
      "Carry loop that clips to a bag strap",
    ],
    faqs: [
      {
        question: "Which size fits my headphones?",
        answer:
          "Standard fits pairs that fold or whose cups turn flat: the Sotto One, Sotto Studio, Calder Drift and " +
          "Halde Atelier. Large fits pairs with deep cups or a fixed frame, such as the Okuri Kumo. For other " +
          "headphones, compare them with the inside sizes in the specifications.",
      },
      {
        question: "Is it waterproof?",
        answer:
          "It is water resistant: the nylon sheds rain and the zip closes tightly, but the case is not sealed. " +
          "Do not leave it standing in water.",
      },
      {
        question: "Is there room for a charger?",
        answer: "Yes. The mesh pocket in the lid holds a cable and a small USB-C charger.",
      },
      {
        question: "How do I clean it?",
        answer: "Wipe the outside with a damp cloth, and brush or vacuum the lining.",
      },
    ],
    tags: ["case", "travel", "headphone case", "accessories"],
    seoTitle: "Halde Hard Case for over-ear headphones",
    seoDescription:
      "Hard travel case for over-ear headphones with a moulded shell, a microfibre lining and a mesh cable " +
      "pocket. Standard and Large, in Black, Moss and Clay.",
    colorways: [
      { key: "black", bodyFinish: "fabric", accent: ["#2e2e30", "brushed-metal"], soft: ["#1d1d1e", "fabric"] },
      { key: "moss", bodyFinish: "fabric", accent: ["#3f4937", "brushed-metal"], soft: ["#47523c", "fabric"] },
      { key: "clay", bodyFinish: "fabric", accent: ["#8f4d38", "brushed-metal"], soft: ["#9a5540", "fabric"] },
    ],
    option: {
      kind: "size",
      values: [
        { label: "Standard", skuCode: "STD" },
        { label: "Large", skuCode: "LRG", priceCents: 6_900 },
      ],
    },
    model: { family: "carry-case", params: { shape: "oval" } },
  },
];
