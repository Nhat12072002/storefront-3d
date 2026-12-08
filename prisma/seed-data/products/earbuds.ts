/**
 * True-wireless earbuds (category "earbuds", 3D family "earbuds").
 * Identifiers, colours, prices and model params follow docs/CATALOG-PLAN.md.
 */
import type { SeedProduct } from "./types";

export const EARBUDS: readonly SeedProduct[] = [
  {
    slug: "sotto-bud",
    name: "Sotto Bud",
    brand: "sotto",
    category: "earbuds",
    skuCode: "BUD",
    tagline: "Noise-cancelling earbuds with 11 mm drivers and 8 hours of battery per charge.",
    description: [
      "The Sotto Bud carries the tuning of the Sotto One into an earbud. Each bud has an 11 mm driver and " +
        "three microphones: two for noise cancelling and one, at the end of the stem, for your voice on calls.",
      "You control it by squeezing the stem. One squeeze plays or pauses, two skip forward, and a long " +
        "squeeze switches between noise cancelling and transparency. Slide a finger up or down the stem to " +
        "set the volume, so your phone can stay in your pocket.",
      "A charge lasts 8 hours with noise cancelling on, and the pebble-shaped case holds three more charges " +
        "for 32 hours in total. The case charges by USB-C or on any Qi wireless pad. Four sizes of silicone " +
        "tips are in the box.",
    ],
    priceCents: 22_900,
    isFeatured: true,
    publishedDaysAgo: 50,
    // Launched this season: its high weight packs a best seller's sales into its first seven weeks.
    demand: 80,
    materials: "Polycarbonate buds and case with a satin finish, stainless steel charging contacts, silicone tips",
    dimensions: "Case 58 × 48 × 24 mm",
    weightGrams: 55,
    specs: [
      { group: "Sound", label: "Driver", value: "11 mm dynamic" },
      { group: "Sound", label: "Frequency response", value: "20 Hz–20 kHz" },
      { group: "Sound", label: "Noise cancelling", value: "Hybrid, 3 microphones per bud, transparency mode" },
      { group: "Battery", label: "Battery life", value: "8 hours per charge with noise cancelling, 32 hours with the case" },
      { group: "Battery", label: "Charging", value: "USB-C or Qi wireless; 10 minutes in the case gives 2 hours" },
      { group: "Connectivity", label: "Bluetooth", value: "5.4 with multipoint for 2 devices" },
      { group: "Connectivity", label: "Codecs", value: "SBC, AAC, aptX Adaptive, LC3" },
      { group: "Build", label: "Water resistance", value: "IP54 buds, IPX2 case" },
      { group: "Build", label: "Controls", value: "Squeeze and slide on the stem" },
      { group: "Build", label: "Bud weight", value: "5.3 g each" },
      { group: "Fit", label: "Ear tips", value: "Silicone in XS, S, M and L" },
      { group: "In the box", label: "Included", value: "Charging case, 4 pairs of ear tips, USB-C cable" },
    ],
    highlights: [
      "11 mm drivers with the tuning of the Sotto One",
      "Noise cancelling with three microphones per bud",
      "8 hours per charge, 32 hours with the case",
      "Squeeze the stem to control, slide for volume",
      "Case charges by USB-C or on a Qi pad",
      "IP54: fine in rain and at the gym",
    ],
    faqs: [
      {
        question: "Do they stay in during a run?",
        answer:
          "With the right tip size they hold for running and gym work: the tip does the gripping, and the " +
          "stem only steadies the bud. If you want a hook over the ear, look at the Calder Pip.",
      },
      {
        question: "Can I use one bud on its own?",
        answer:
          "Yes. Either bud works alone for calls and music, and the other can stay in the case to charge.",
      },
      {
        question: "Do they work with both iPhone and Android?",
        answer:
          "Yes. iPhones connect with AAC and recent Android phones with aptX Adaptive or LC3. Every control " +
          "works without an app.",
      },
      {
        question: "How long does the case take to charge?",
        answer: "About 90 minutes by USB-C and about three hours on a wireless pad.",
      },
      {
        question: "How does it differ from the Sotto Bud Lite?",
        answer:
          "The Bud adds noise cancelling, wireless charging, volume control on the stem and a larger driver. " +
          "The Bud Lite is smaller, lighter and costs less.",
      },
    ],
    tags: ["wireless", "noise cancelling", "earbuds", "bluetooth", "wireless charging"],
    seoTitle: "Sotto Bud noise-cancelling wireless earbuds",
    seoDescription:
      "Wireless earbuds with 11 mm drivers, hybrid noise cancelling, stem controls and 32 hours of battery " +
      "with the case. USB-C and Qi charging.",
    colorways: [
      {
        key: "graphite",
        bodyFinish: "satin",
        accent: ["#b9bbbe", "polished-metal"],
        soft: ["#3a3a3c", "leather"],
        detail: "#2456d6",
      },
      {
        key: "stone",
        bodyFinish: "satin",
        accent: ["#a9acb0", "polished-metal"],
        soft: ["#e2e0da", "leather"],
        detail: "#2456d6",
      },
      {
        key: "blueprint",
        bodyFinish: "satin",
        accent: ["#b9bbbe", "polished-metal"],
        soft: ["#dfe3ee", "leather"],
        detail: "#f2f1ed",
      },
    ],
    model: { family: "earbuds", params: { style: "stem", caseShape: "pebble" } },
  },
  {
    slug: "sotto-bud-lite",
    name: "Sotto Bud Lite",
    brand: "sotto",
    category: "earbuds",
    skuCode: "BUDLITE",
    tagline: "Small everyday earbuds with 7 hours of battery and a case that fits a coin pocket.",
    description: [
      "The Sotto Bud Lite is the smallest thing we sell. Each bud weighs 4.6 g and sits inside the bowl of " +
        "the ear with no stem, and the square case is 48 mm across: small enough for the coin pocket of a " +
        "pair of jeans.",
      "There is no active noise cancelling. The silicone tips seal the ear canal and block a fair amount on " +
        "their own, and an awareness mode uses the microphones to let traffic and announcements through when " +
        "you need them.",
      "A charge lasts 7 hours and the case adds three more, for 28 hours in total. A tap on either bud " +
        "plays or pauses, two taps skip, and a long press calls up your phone's assistant.",
    ],
    priceCents: 12_900,
    publishedDaysAgo: 281,
    demand: 3,
    secondUnitChance: 0.08,
    materials: "Matt polycarbonate buds and case, silicone tips",
    dimensions: "Case 48 × 48 × 25 mm",
    weightGrams: 45,
    specs: [
      { group: "Sound", label: "Driver", value: "10 mm dynamic" },
      { group: "Sound", label: "Frequency response", value: "20 Hz–20 kHz" },
      { group: "Sound", label: "Noise cancelling", value: "None; passive isolation with an awareness mode" },
      { group: "Battery", label: "Battery life", value: "7 hours per charge, 28 hours with the case" },
      { group: "Battery", label: "Charging", value: "USB-C; 10 minutes in the case gives 90 minutes" },
      { group: "Connectivity", label: "Bluetooth", value: "5.3, one device at a time" },
      { group: "Connectivity", label: "Codecs", value: "SBC, AAC" },
      { group: "Build", label: "Water resistance", value: "IPX4" },
      { group: "Build", label: "Controls", value: "Tap controls on both buds" },
      { group: "Build", label: "Bud weight", value: "4.6 g each" },
      { group: "Fit", label: "Ear tips", value: "Silicone in S, M and L" },
      { group: "In the box", label: "Included", value: "Charging case, 3 pairs of ear tips, USB-C cable" },
    ],
    highlights: [
      "4.6 g per bud, with no stem",
      "Square case 48 mm across",
      "7 hours per charge, 28 hours with the case",
      "Awareness mode lets traffic through",
      "IPX4 for rain and sweat",
    ],
    faqs: [
      {
        question: "Is there noise cancelling?",
        answer:
          "No. The ear tips block a good share of outside noise by sealing the ear. For active noise " +
          "cancelling choose the Sotto Bud.",
      },
      {
        question: "Can I change the volume from the buds?",
        answer: "No. Volume is set on your phone or watch. Taps handle play, pause, skip and calls.",
      },
      {
        question: "Does the case charge wirelessly?",
        answer: "No, by USB-C only. A full charge takes about an hour.",
      },
      {
        question: "Do they connect to two devices at once?",
        answer:
          "No, one at a time. They remember up to six devices and reconnect to the one you used last.",
      },
      {
        question: "Will they fit small ears?",
        answer:
          "They are our smallest buds and come with three tip sizes. People who find stem designs loose often " +
          "get on well with this shape.",
      },
    ],
    tags: ["wireless", "earbuds", "bluetooth", "compact", "everyday"],
    seoTitle: "Sotto Bud Lite small wireless earbuds",
    seoDescription:
      "Small wireless earbuds at 4.6 g per bud, with 28 hours of battery from a 48 mm case, an awareness " +
      "mode and IPX4 water resistance.",
    colorways: [
      {
        key: "stone",
        bodyFinish: "matte",
        accent: ["#a9acb0", "satin"],
        soft: ["#dcdad3", "leather"],
        detail: "#2456d6",
      },
      {
        key: "graphite",
        bodyFinish: "matte",
        accent: ["#55575a", "satin"],
        soft: ["#3a3a3c", "leather"],
        detail: "#2456d6",
      },
      {
        key: "sand",
        bodyFinish: "matte",
        accent: ["#a8916f", "satin"],
        soft: ["#ddd0bb", "leather"],
        detail: "#2456d6",
      },
    ],
    model: { family: "earbuds", params: { style: "bean", caseShape: "square" } },
  },
  {
    slug: "calder-pip",
    name: "Calder Pip",
    brand: "calder",
    category: "earbuds",
    skuCode: "PIP",
    tagline: "Sport earbuds with ear hooks, an IP57 rating and 10 hours of battery per charge.",
    description: [
      "The Calder Pip hooks over the ear, so it stays put on a trail run, a bike ride or a set of burpees. " +
        "The hooks are soft silicone over a wire core that you can bend to match your ear.",
      "It is rated IP57: sealed against dust and able to survive half an hour under a metre of water. Sweat " +
        "and rain are no concern, and after a muddy run you can rinse the buds under a tap.",
      "Each bud has one real button that works with wet fingers. A charge lasts 10 hours and the case holds " +
        "three more. The Pip has no noise cancelling, by design: an awareness mode keeps traffic audible, " +
        "and you can switch it off on a treadmill.",
    ],
    priceCents: 14_900,
    compareAtCents: 17_900,
    publishedDaysAgo: 166,
    demand: 4.5,
    materials: "Rubberised polycarbonate buds, silicone hooks over a steel wire core, silicone tips",
    dimensions: "Case 80 × 40 × 32 mm",
    weightGrams: 78,
    specs: [
      { group: "Sound", label: "Driver", value: "10 mm dynamic" },
      { group: "Sound", label: "Frequency response", value: "20 Hz–20 kHz" },
      { group: "Sound", label: "Noise cancelling", value: "None; awareness mode on or off" },
      { group: "Battery", label: "Battery life", value: "10 hours per charge, 40 hours with the case" },
      { group: "Battery", label: "Charging", value: "USB-C; 10 minutes in the case gives 2 hours" },
      { group: "Connectivity", label: "Bluetooth", value: "5.3 with multipoint for 2 devices" },
      { group: "Connectivity", label: "Codecs", value: "SBC, AAC" },
      { group: "Build", label: "Water resistance", value: "IP57 buds, IPX4 case" },
      { group: "Build", label: "Controls", value: "One button per bud" },
      { group: "Build", label: "Bud weight", value: "8.2 g each" },
      { group: "Fit", label: "Ear hooks", value: "Silicone over a bendable wire core" },
      { group: "Fit", label: "Ear tips", value: "Silicone in S, M and L" },
      { group: "In the box", label: "Included", value: "Charging case, 3 pairs of ear tips, USB-C cable" },
    ],
    highlights: [
      "Ear hooks that hold on runs and rides",
      "IP57: rinse them under a tap",
      "10 hours per charge, 40 hours with the case",
      "A real button on each bud",
      "Awareness mode keeps traffic audible",
    ],
    faqs: [
      {
        question: "Can I swim with them?",
        answer:
          "No. IP57 covers rain, sweat, rinsing and an accidental drop in water. Bluetooth does not carry " +
          "under water, and pool chemicals wear the seals.",
      },
      {
        question: "Do the hooks work with glasses?",
        answer:
          "Yes, for most frames. The hook is thin and sits behind the arm of the glasses. Bend the wire core " +
          "slightly outward if the two press together.",
      },
      {
        question: "Is the case waterproof too?",
        answer:
          "The case is splash resistant (IPX4). Dry the buds before you put them back so the charging " +
          "contacts stay clean.",
      },
      {
        question: "Why is there no noise cancelling?",
        answer:
          "The Pip is made for exercise outdoors, where hearing cars and other people matters. The tips " +
          "still seal well enough for music to sound full.",
      },
    ],
    tags: ["wireless", "earbuds", "bluetooth", "sport", "waterproof"],
    seoTitle: "Calder Pip sport earbuds with ear hooks",
    seoDescription:
      "Sport earbuds with bendable ear hooks, an IP57 rating, a real button on each bud and 40 hours of " +
      "battery with the case.",
    colorways: [
      {
        key: "moss",
        bodyFinish: "matte",
        accent: ["#3f4937", "matte"],
        soft: ["#2f3728", "leather"],
        detail: "#e6dfd1",
      },
      {
        key: "clay",
        bodyFinish: "matte",
        accent: ["#8f4d38", "matte"],
        soft: ["#6e3a2a", "leather"],
        detail: "#e6dfd1",
      },
      {
        key: "ink",
        bodyFinish: "matte",
        accent: ["#151d30", "matte"],
        soft: ["#111827", "leather"],
        detail: "#b5654a",
      },
    ],
    model: { family: "earbuds", params: { style: "sport-hook", caseShape: "pill" } },
  },
  {
    slug: "okuri-shizuku",
    name: "Okuri Shizuku",
    brand: "okuri",
    category: "earbuds",
    skuCode: "SHIZUKU",
    tagline: "Wireless earbuds in polished steel shells, with a dynamic and a balanced-armature driver in each.",
    description: [
      "Shizuku means droplet, which describes the shape. Each shell is machined from stainless steel and " +
        "polished, and inside sit two drivers: a 10 mm dynamic driver for bass and midrange and a balanced " +
        "armature for the top octaves.",
      "The tuning is flat and detailed, closer to a studio monitor than to most earbuds. Okuri supports " +
        "LDAC and aptX Lossless, so a recent Android phone can send close to CD quality over Bluetooth. " +
        "iPhones use AAC.",
      "Steel has a cost. Each bud weighs 7.4 g, about two grams more than a plastic one, and a charge lasts " +
        "6.5 hours. The aluminium case adds three charges and can sit on a Qi pad. Noise cancelling is " +
        "included and tuned mildly, so it does not colour the sound.",
    ],
    priceCents: 34_900,
    publishedDaysAgo: 117,
    demand: 2,
    materials: "Polished stainless steel shells, anodised aluminium case, silicone and foam tips",
    dimensions: "Case 62 × 46 × 27 mm",
    weightGrams: 76,
    specs: [
      { group: "Sound", label: "Drivers", value: "10 mm dynamic and one balanced armature per bud" },
      { group: "Sound", label: "Frequency response", value: "10 Hz–40 kHz" },
      { group: "Sound", label: "Noise cancelling", value: "Hybrid, tuned mild; transparency mode" },
      { group: "Battery", label: "Battery life", value: "6.5 hours per charge, 26 hours with the case" },
      { group: "Battery", label: "Charging", value: "USB-C or Qi wireless" },
      { group: "Connectivity", label: "Bluetooth", value: "5.4 with multipoint for 2 devices" },
      { group: "Connectivity", label: "Codecs", value: "SBC, AAC, aptX Lossless, LDAC" },
      { group: "Build", label: "Shells", value: "Polished stainless steel" },
      { group: "Build", label: "Water resistance", value: "IPX4" },
      { group: "Build", label: "Bud weight", value: "7.4 g each" },
      { group: "Fit", label: "Ear tips", value: "Silicone in XS, S, M and L; foam in S, M and L" },
      { group: "In the box", label: "Included", value: "Aluminium charging case, 7 pairs of ear tips, USB-C cable, leather pouch" },
    ],
    highlights: [
      "Machined and polished stainless steel shells",
      "Two drivers per bud: dynamic and balanced armature",
      "LDAC and aptX Lossless for Android phones",
      "Flat, detailed tuning",
      "Silicone and foam tips, seven pairs in all",
    ],
    faqs: [
      {
        question: "Are they heavy in the ear?",
        answer:
          "At 7.4 g they are about two grams heavier than plastic earbuds. Most people stop noticing after a " +
          "few minutes, but for running we would pick something lighter.",
      },
      {
        question: "Will I hear the benefit of LDAC on an iPhone?",
        answer:
          "No. iPhones send AAC, which the Shizuku plays well, but the high-bitrate codecs need an Android " +
          "phone or a dedicated player.",
      },
      {
        question: "When should I use the foam tips?",
        answer:
          "Foam expands to fill the ear canal, which improves isolation and bass if silicone never quite " +
          "seals for you. Foam tips wear out and need replacing every few months.",
      },
      {
        question: "Does the polished steel scratch?",
        answer:
          "It picks up fine marks over time, like a watch case. The leather pouch keeps the case from rubbing " +
          "against keys.",
      },
    ],
    tags: ["wireless", "noise cancelling", "earbuds", "bluetooth", "audiophile", "metal"],
    seoTitle: "Okuri Shizuku steel wireless earbuds",
    seoDescription:
      "Wireless earbuds in polished stainless steel with two drivers per bud, LDAC and aptX Lossless, and " +
      "a flat, detailed tuning. In Silver and Black.",
    colorways: [
      {
        key: "silver",
        bodyFinish: "polished-metal",
        accent: ["#a9acb0", "brushed-metal"],
        soft: ["#2e2e30", "leather"],
        detail: "#c8b48a",
      },
      {
        key: "black",
        bodyFinish: "polished-metal",
        accent: ["#2e2e30", "brushed-metal"],
        soft: ["#1d1d1e", "leather"],
        detail: "#c8b48a",
      },
    ],
    model: { family: "earbuds", params: { style: "bean", caseShape: "pebble" } },
  },
];
