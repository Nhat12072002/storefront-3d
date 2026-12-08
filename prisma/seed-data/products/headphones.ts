/**
 * Over-ear headphones (category "headphones", 3D family "over-ear").
 * Identifiers, colours, options, prices and model params follow docs/CATALOG-PLAN.md.
 */
import type { SeedProduct } from "./types";

export const HEADPHONES: readonly SeedProduct[] = [
  {
    slug: "sotto-one",
    name: "Sotto One",
    brand: "sotto",
    category: "headphones",
    skuCode: "ONE",
    tagline: "Wireless noise-cancelling headphones with 40 mm drivers and 38 hours of battery.",
    description: [
      "The Sotto One is our own over-ear headphone, and the pair we hand over first when someone wants one " +
        "set for commuting, calls and music at home. Each cup holds a 40 mm dynamic driver in a sealed " +
        "aluminium housing. Four microphones per side measure the noise around you and cancel it.",
      "The dial on the right cup turns for volume and presses to play, pause or answer a call. A button on " +
        "the left cup steps through noise cancelling, transparency and off. There is no touch panel to brush " +
        "by accident.",
      "One charge lasts 38 hours with noise cancelling on, and ten minutes on a USB-C charger adds about five " +
        "hours. With a flat battery the headphones still play through the 3.5 mm cable. The ear cushions are " +
        "held by magnets and pull straight off, so a worn pair is replaced in seconds.",
    ],
    priceCents: 44_900,
    isFeatured: true,
    publishedDaysAgo: 418,
    demand: 15,
    materials:
      "Anodised aluminium cups and yokes, stainless steel headband core, memory-foam cushions in lambskin " +
      "leather or woven fabric",
    dimensions: "190 × 165 × 82 mm",
    weightGrams: 318,
    specs: [
      { group: "Sound", label: "Driver", value: "40 mm dynamic, titanium-coated diaphragm" },
      { group: "Sound", label: "Design", value: "Closed-back, over-ear" },
      { group: "Sound", label: "Frequency response", value: "10 Hz–40 kHz wired, 20 Hz–20 kHz over Bluetooth" },
      { group: "Sound", label: "Noise cancelling", value: "Hybrid, 4 microphones per cup, transparency mode" },
      { group: "Battery", label: "Battery life", value: "38 hours with noise cancelling, 50 hours without" },
      { group: "Battery", label: "Charging", value: "USB-C, full in 2 hours; 10 minutes gives 5 hours" },
      { group: "Connectivity", label: "Bluetooth", value: "5.4 with multipoint for 2 devices" },
      { group: "Connectivity", label: "Codecs", value: "SBC, AAC, aptX Adaptive, LC3" },
      { group: "Connectivity", label: "Wired", value: "USB-C audio up to 24-bit/96 kHz, 3.5 mm analogue" },
      { group: "Build", label: "Controls", value: "Volume dial on the right cup, mode button on the left" },
      { group: "Build", label: "Ear cushions", value: "Magnetic, replaceable; leather or fabric" },
      { group: "In the box", label: "Included", value: "Felt pouch, USB-C cable, 1.2 m 3.5 mm cable" },
    ],
    highlights: [
      "40 mm dynamic drivers in sealed aluminium cups",
      "Noise cancelling with four microphones per side",
      "38 hours per charge; 10 minutes adds 5 hours",
      "A volume dial and real buttons on the cups",
      "Magnetic ear cushions you can replace yourself",
      "Plays over Bluetooth, USB-C or a 3.5 mm cable",
    ],
    faqs: [
      {
        question: "What is the difference between leather pads and fabric pads?",
        answer:
          "Leather seals a little better, so bass is slightly fuller and noise cancelling slightly stronger. " +
          "Fabric breathes more and stays cooler over long sessions. Both use the same memory foam and the " +
          "same magnetic mount.",
      },
      {
        question: "Can I use them while they charge?",
        answer:
          "Yes. Over USB-C they charge and play audio from a computer or phone at the same time.",
      },
      {
        question: "Do they work with a flat battery?",
        answer:
          "Yes, through the 3.5 mm cable. Noise cancelling and the microphones need power, so those stay off " +
          "until you charge.",
      },
      {
        question: "Can I connect to my laptop and phone at once?",
        answer:
          "Yes. Multipoint keeps two devices connected and switches to whichever one starts playing or ringing.",
      },
      {
        question: "Do they fold?",
        answer:
          "The cups turn flat so the headphones slide into the felt pouch or a bag pocket. The headband does " +
          "not fold in half. For a suitcase we suggest the Halde Hard Case in the Standard size.",
      },
      {
        question: "How do I replace the ear cushions?",
        answer:
          "Pull the cushion straight away from the cup; the magnets let go with light force. Line the new " +
          "cushion up with the two pins and it snaps into place.",
      },
    ],
    tags: ["wireless", "noise cancelling", "over-ear", "bluetooth", "closed-back", "travel"],
    seoTitle: "Sotto One wireless noise-cancelling headphones",
    seoDescription:
      "Over-ear wireless headphones with 40 mm drivers, hybrid noise cancelling and 38 hours of battery. " +
      "Four colours, with leather or fabric ear pads.",
    colorways: [
      {
        key: "graphite",
        bodyFinish: "satin",
        accent: ["#b9bbbe", "brushed-metal"],
        soft: ["#232325", "leather"],
        detail: "#2456d6",
      },
      {
        key: "stone",
        bodyFinish: "satin",
        accent: ["#a9acb0", "brushed-metal"],
        soft: ["#b9b5aa", "leather"],
        detail: "#2456d6",
      },
      {
        key: "blueprint",
        bodyFinish: "satin",
        accent: ["#b9bbbe", "brushed-metal"],
        soft: ["#1c2c5e", "leather"],
        detail: "#f2f1ed",
      },
      {
        key: "sand",
        bodyFinish: "satin",
        accent: ["#c8b48a", "brushed-metal"],
        soft: ["#a8916f", "leather"],
        detail: "#2456d6",
      },
    ],
    option: {
      kind: "finish",
      values: [
        { label: "Leather pads", skuCode: "LTH" },
        { label: "Fabric pads", skuCode: "FAB" },
      ],
    },
    model: { family: "over-ear", params: { cupShape: "oval", band: "single", yoke: "fork", back: "closed" } },
    stockExceptions: [{ colorKey: "sand", optionLabel: "Fabric pads", quantity: 4 }],
  },
  {
    slug: "sotto-one-open",
    name: "Sotto One Open",
    brand: "sotto",
    category: "headphones",
    skuCode: "ONEOPEN",
    tagline: "Open-back wired headphones with 50 mm drivers for mixing and long listening at home.",
    description: [
      "The Sotto One Open uses the frame of the Sotto One with the electronics taken out and the backs of " +
        "the cups opened up. Behind each steel grille sits a 50 mm driver with free air behind it, which " +
        "gives a wide, even sound that suits mixing and long evenings with records.",
      "Open cups let sound out as well as in. People next to you will hear your music and you will hear the " +
        "room, so these belong at a desk or in a living room and are a poor choice for a train.",
      "At 120 ohms they play from a laptop or phone, but they are at their best on a headphone amplifier " +
        "such as the Sotto Link. Two cables are in the box: 3 m with a 6.35 mm plug for an amplifier and " +
        "1.5 m with a 3.5 mm plug for a laptop. The velour cushions use the same magnetic mount as the " +
        "Sotto One.",
    ],
    priceCents: 59_900,
    isFeatured: true,
    publishedDaysAgo: 133,
    demand: 3,
    materials:
      "Anodised aluminium cups and yokes, steel grilles and headband core, velour cushions over memory foam",
    dimensions: "190 × 165 × 84 mm",
    weightGrams: 296,
    specs: [
      { group: "Sound", label: "Driver", value: "50 mm dynamic, bio-cellulose diaphragm" },
      { group: "Sound", label: "Design", value: "Open-back, over-ear" },
      { group: "Sound", label: "Frequency response", value: "6 Hz–42 kHz" },
      { group: "Sound", label: "Impedance", value: "120 Ω" },
      { group: "Sound", label: "Sensitivity", value: "99 dB/mW" },
      { group: "Connectivity", label: "Cable entry", value: "3.5 mm socket on each cup" },
      { group: "Connectivity", label: "Cables", value: "3 m with 6.35 mm plug, 1.5 m with 3.5 mm plug" },
      { group: "Build", label: "Ear cushions", value: "Velour over memory foam, magnetic and replaceable" },
      { group: "Build", label: "Headband", value: "Steel core with a fabric-covered pad" },
      { group: "In the box", label: "Included", value: "Two cables, felt pouch" },
    ],
    highlights: [
      "50 mm drivers in open-back cups",
      "Wide, even sound for mixing and long listening",
      "120 Ω: at its best on a headphone amplifier",
      "Two cables in the box, 3 m and 1.5 m",
      "Velour cushions on a magnetic mount",
    ],
    faqs: [
      {
        question: "Do open-back headphones leak sound?",
        answer:
          "Yes. At normal volume a person sitting next to you hears your music clearly, and you hear what goes " +
          "on in the room. Choose the closed Sotto One or Sotto Studio for shared offices and travel.",
      },
      {
        question: "Do I need a headphone amplifier?",
        answer:
          "Not strictly. A laptop or phone reaches a comfortable level. An amplifier such as the Sotto Link " +
          "gives more headroom and tighter bass, which you notice most on quiet recordings.",
      },
      {
        question: "Is there a microphone or Bluetooth?",
        answer: "No. The Sotto One Open is wired only and has no microphone, battery or controls.",
      },
      {
        question: "Can I fit the leather cushions from the Sotto One?",
        answer:
          "They fit the same magnetic mount, but leather seals the cup and changes the tuning: more bass and " +
          "less openness. We recommend staying with velour.",
      },
      {
        question: "How does it differ from the Sotto Studio?",
        answer:
          "The Studio is closed and isolates, which is what you want when recording next to a microphone. " +
          "The One Open is for mixing and listening, where a wide and natural sound matters more than isolation.",
      },
    ],
    tags: ["wired", "open-back", "over-ear", "reference", "studio"],
    seoTitle: "Sotto One Open open-back wired headphones",
    seoDescription:
      "Open-back wired headphones with 50 mm drivers and velour cushions, for mixing and long listening " +
      "at home. 120 Ω, with 3 m and 1.5 m cables.",
    colorways: [
      {
        key: "graphite",
        bodyFinish: "satin",
        accent: ["#b9bbbe", "brushed-metal"],
        soft: ["#2a2a2c", "fabric"],
        detail: "#2456d6",
      },
      {
        key: "stone",
        bodyFinish: "satin",
        accent: ["#a9acb0", "brushed-metal"],
        soft: ["#8f8c84", "fabric"],
        detail: "#2456d6",
      },
    ],
    model: {
      family: "over-ear",
      params: { cupShape: "oval", band: "single", yoke: "fork", back: "open", wired: true },
    },
  },
  {
    slug: "sotto-studio",
    name: "Sotto Studio",
    brand: "sotto",
    category: "headphones",
    skuCode: "STUDIO",
    tagline: "Closed-back studio headphones for recording and editing, with two detachable cables.",
    description: [
      "The Sotto Studio is a working tool. The closed cups keep the click track out of the microphone and " +
        "outside noise out of your ears: about 26 dB of isolation without any electronics. The 45 mm drivers " +
        "are tuned flat, so a mix that sounds right here holds up on speakers.",
      "Each cup swivels 90 degrees for one-ear monitoring, and so the pair lies flat around your neck or in " +
        "a drawer. The cable locks into the left cup with a quarter turn. You get a 3 m coiled cable for the " +
        "studio and a 1.2 m straight cable for a laptop.",
      "Ear pads, headband pad and cables are all replaceable without tools.",
    ],
    priceCents: 32_900,
    publishedDaysAgo: 349,
    demand: 3,
    materials: "Glass-filled nylon cups, steel headband and stems, protein-leather pads over memory foam",
    dimensions: "180 × 172 × 86 mm",
    weightGrams: 285,
    specs: [
      { group: "Sound", label: "Driver", value: "45 mm dynamic" },
      { group: "Sound", label: "Design", value: "Closed-back, over-ear" },
      { group: "Sound", label: "Frequency response", value: "5 Hz–35 kHz" },
      { group: "Sound", label: "Impedance", value: "64 Ω" },
      { group: "Sound", label: "Sensitivity", value: "100 dB/mW" },
      { group: "Sound", label: "Isolation", value: "About 26 dB, passive" },
      { group: "Connectivity", label: "Cable entry", value: "Single-sided, locking 3.5 mm socket" },
      { group: "Connectivity", label: "Cables", value: "3 m coiled and 1.2 m straight, 3.5 mm plugs" },
      { group: "Build", label: "Cups", value: "Swivel 90° for one-ear monitoring" },
      { group: "Build", label: "Pads", value: "Replaceable ear pads and headband pad" },
      { group: "In the box", label: "Included", value: "Two cables, screw-on 6.35 mm adapter, drawstring bag" },
    ],
    highlights: [
      "45 mm drivers tuned flat for mixing",
      "Closed cups with about 26 dB of isolation",
      "Cups swivel for one-ear monitoring",
      "Coiled and straight cables, both locking",
      "Pads and cables replaceable without tools",
    ],
    faqs: [
      {
        question: "Can I use them with a phone or laptop?",
        answer:
          "Yes. At 64 Ω they reach a full level from a phone, laptop or audio interface. Use the 1.2 m " +
          "straight cable; the 6.35 mm adapter is only needed for studio gear.",
      },
      {
        question: "Are they good for everyday listening too?",
        answer:
          "They are tuned flat, with less bass lift than most consumer headphones. Many people like that for " +
          "music at home. If you want wireless and noise cancelling, look at the Sotto One.",
      },
      {
        question: "How much sound leaks out?",
        answer:
          "Very little. You can record vocals with a click track and it will not bleed into the microphone " +
          "at normal levels.",
      },
      {
        question: "Do they fold?",
        answer:
          "The cups turn flat but the headband does not fold. They fit the Halde Hard Case in the Standard size.",
      },
      {
        question: "Can I replace the ear pads?",
        answer: "Yes. The pads pull off a lip around the cup and a new pair stretches on in about a minute.",
      },
    ],
    tags: ["wired", "closed-back", "over-ear", "studio", "monitoring"],
    seoTitle: "Sotto Studio closed-back studio headphones",
    seoDescription:
      "Closed-back wired headphones for recording and editing: 45 mm drivers tuned flat, 26 dB of isolation, " +
      "swivelling cups and two locking cables.",
    colorways: [
      {
        key: "black",
        bodyFinish: "matte",
        accent: ["#55575a", "brushed-metal"],
        soft: ["#1c1c1d", "leather"],
        detail: "#2456d6",
      },
      {
        key: "stone",
        bodyFinish: "matte",
        accent: ["#8d9094", "brushed-metal"],
        soft: ["#a39f96", "leather"],
        detail: "#2456d6",
      },
    ],
    model: { family: "over-ear", params: { cupShape: "squircle", band: "split", yoke: "stem", wired: true } },
  },
  {
    slug: "calder-drift",
    name: "Calder Drift",
    brand: "calder",
    category: "headphones",
    skuCode: "DRIFT",
    tagline: "Folding wireless headphones with noise cancelling, 45 hours of battery and a weight of 238 g.",
    description: [
      "The Calder Drift is built for bags. It folds at both hinges to 150 × 130 mm and weighs 238 g, so it " +
        "fits a jacket pocket or the seat-back net on a plane.",
      "Noise cancelling adapts to what is around you: it works hardest on engine drone and backs off in a " +
        "still room, so you do not feel pressure on your ears. A charge lasts 45 hours with noise cancelling " +
        "on, enough for a long-haul flight there and back, and five minutes on a charger adds four hours.",
      "Controls are three buttons on the right cup that you can find through gloves. The headband and " +
        "cushions are covered in a woven fabric that breathes better than leather on a warm day.",
    ],
    priceCents: 24_900,
    compareAtCents: 29_900,
    publishedDaysAgo: 247,
    demand: 3.2,
    materials: "Recycled polycarbonate cups, aluminium ring yokes, steel hinges, woven fabric over foam",
    dimensions: "170 × 172 × 75 mm open, 150 × 130 × 75 mm folded",
    weightGrams: 238,
    specs: [
      { group: "Sound", label: "Driver", value: "35 mm dynamic" },
      { group: "Sound", label: "Frequency response", value: "20 Hz–20 kHz" },
      { group: "Sound", label: "Noise cancelling", value: "Adaptive, 3 microphones per cup, transparency mode" },
      { group: "Battery", label: "Battery life", value: "45 hours with noise cancelling, 60 hours without" },
      { group: "Battery", label: "Charging", value: "USB-C, full in 1.5 hours; 5 minutes gives 4 hours" },
      { group: "Connectivity", label: "Bluetooth", value: "5.3 with multipoint for 2 devices" },
      { group: "Connectivity", label: "Codecs", value: "SBC, AAC, aptX" },
      { group: "Connectivity", label: "Wired", value: "3.5 mm analogue" },
      { group: "Build", label: "Folding", value: "Folds at both hinges" },
      { group: "Build", label: "Controls", value: "Three buttons on the right cup" },
      { group: "In the box", label: "Included", value: "Zip pouch, USB-C cable, 3.5 mm cable" },
    ],
    highlights: [
      "Folds to 150 × 130 mm and weighs 238 g",
      "Adaptive noise cancelling with transparency mode",
      "45 hours per charge; 5 minutes adds 4 hours",
      "Three buttons you can use with gloves",
      "Woven fabric cushions that stay cool",
    ],
    faqs: [
      {
        question: "How does the noise cancelling compare with the Sotto One?",
        answer:
          "The Sotto One cancels more, especially voices and office noise, because it has more microphones and " +
          "a deeper seal. The Drift handles engine and road drone well and weighs 80 g less.",
      },
      {
        question: "Does it fit larger heads?",
        answer:
          "The headband extends 35 mm per side and the cups pivot. The round cups are smaller than the Sotto " +
          "One's, so they rest partly on larger ears.",
      },
      {
        question: "Can I use it wired on a plane?",
        answer:
          "Yes. The 3.5 mm cable works even with a flat battery. A two-prong flight adapter is not included.",
      },
      {
        question: "Is it rated for rain?",
        answer:
          "It is not waterproof. Light rain on the walk from the station does no harm; dry it before you " +
          "fold it away.",
      },
    ],
    tags: ["wireless", "noise cancelling", "over-ear", "bluetooth", "folding", "travel"],
    seoTitle: "Calder Drift folding wireless headphones",
    seoDescription:
      "Folding wireless headphones for travel: adaptive noise cancelling, 45 hours of battery and 238 g. " +
      "In Moss, Clay and Ink.",
    colorways: [
      {
        key: "moss",
        bodyFinish: "matte",
        accent: ["#47523c", "satin"],
        soft: ["#3b4433", "fabric"],
        detail: "#e6dfd1",
      },
      {
        key: "clay",
        bodyFinish: "matte",
        accent: ["#8f4d38", "satin"],
        soft: ["#7d4331", "fabric"],
        detail: "#e6dfd1",
      },
      {
        key: "ink",
        bodyFinish: "matte",
        accent: ["#151d30", "satin"],
        soft: ["#18213a", "fabric"],
        detail: "#b5654a",
      },
    ],
    model: { family: "over-ear", params: { cupShape: "round", band: "single", yoke: "ring" } },
    stockExceptions: [{ colorKey: "clay", quantity: 0 }],
  },
  {
    slug: "okuri-kumo",
    name: "Okuri Kumo",
    brand: "okuri",
    category: "headphones",
    skuCode: "KUMO",
    tagline: "Open-back headphones with turned wooden cups and 50 mm drivers, made in numbered runs.",
    description: [
      "Kumo means cloud. Okuri turns each cup from a single block of walnut or ebony, oils it by hand and " +
        "fits a 50 mm driver behind an open steel grille. Wood varies from block to block, so the grain on " +
        "your pair will not match the photographs exactly.",
      "The headband is a leather strap hung between two steel hoops. It settles to the shape of your head " +
        "with no click-stops and spreads the 365 g evenly, so the pair stays comfortable through a whole album.",
      "At 300 ohms the Kumo needs a headphone amplifier: a phone or laptop will sound thin and faint. Two " +
        "braided 1.8 m cables are included, one with a 6.35 mm plug and one with a 4.4 mm balanced plug. " +
        "Okuri makes 150 pairs per run and engraves the number inside the left hoop.",
    ],
    priceCents: 74_900,
    badge: "Limited edition",
    publishedDaysAgo: 73,
    demand: 2,
    materials:
      "Solid walnut or ebony cups, stainless steel hoops and grilles, vegetable-tanned leather strap, " +
      "lambskin cushions",
    dimensions: "205 × 195 × 100 mm",
    weightGrams: 365,
    specs: [
      { group: "Sound", label: "Driver", value: "50 mm dynamic, bio-cellulose diaphragm" },
      { group: "Sound", label: "Design", value: "Open-back, over-ear" },
      { group: "Sound", label: "Frequency response", value: "8 Hz–40 kHz" },
      { group: "Sound", label: "Impedance", value: "300 Ω" },
      { group: "Sound", label: "Sensitivity", value: "98 dB/mW" },
      { group: "Connectivity", label: "Cable entry", value: "3.5 mm socket on each cup" },
      { group: "Connectivity", label: "Cables", value: "Two 1.8 m braided cables: 6.35 mm and 4.4 mm balanced" },
      { group: "Build", label: "Cups", value: "Solid walnut or ebony, oiled" },
      { group: "Build", label: "Headband", value: "Self-adjusting leather strap on steel hoops" },
      { group: "Build", label: "Edition", value: "150 pairs per run, numbered" },
      { group: "In the box", label: "Included", value: "Two cables, wooden storage box, cleaning cloth" },
    ],
    highlights: [
      "Cups turned from solid walnut or ebony",
      "50 mm open-back drivers",
      "Self-adjusting leather headband",
      "6.35 mm and 4.4 mm balanced cables included",
      "Numbered runs of 150 pairs",
    ],
    faqs: [
      {
        question: "Which amplifier do I need?",
        answer:
          "One that delivers at least 100 mW into 300 Ω. The Sotto Link does (280 mW), and so does the " +
          "headphone output of the Okuri A-1. A phone or laptop is not enough.",
      },
      {
        question: "Will the wood change over time?",
        answer:
          "Oiled walnut darkens slightly in the first year and ebony stays close to black. Wipe the cups with " +
          "the dry cloth from the box; once a year a drop of furniture oil keeps the surface from drying out.",
      },
      {
        question: "Do they leak sound?",
        answer: "Yes, like all open-back headphones. They are made for listening at home.",
      },
      {
        question: "Do they fit the Halde Hard Case?",
        answer: "Only the Large size. The Kumo does not fold and its cups are deeper than most.",
      },
      {
        question: "What does limited edition mean here?",
        answer:
          "Okuri makes the Kumo in runs of 150 pairs when it has seasoned wood ready. When a run sells out " +
          "there can be a gap of several months before the next.",
      },
    ],
    tags: ["wired", "open-back", "over-ear", "wood", "limited edition"],
    seoTitle: "Okuri Kumo wooden open-back headphones",
    seoDescription:
      "Open-back wired headphones with cups turned from solid walnut or ebony, 50 mm drivers and a " +
      "self-adjusting leather headband. Numbered runs of 150.",
    colorways: [
      {
        key: "walnut",
        bodyFinish: "wood",
        accent: ["#b9bbbe", "brushed-metal"],
        soft: ["#3a2a20", "leather"],
        detail: "#c8b48a",
      },
      {
        key: "ebony",
        bodyFinish: "wood",
        accent: ["#c8b48a", "brushed-metal"],
        soft: ["#1a1513", "leather"],
        detail: "#c8b48a",
      },
    ],
    model: {
      family: "over-ear",
      params: { cupShape: "round", band: "suspension", yoke: "ring", back: "open", wired: true },
    },
    stockExceptions: [
      { colorKey: "walnut", quantity: 3 },
      { colorKey: "ebony", quantity: 2 },
    ],
  },
  {
    slug: "halde-atelier",
    name: "Halde Atelier",
    brand: "halde",
    category: "headphones",
    skuCode: "ATELIER",
    tagline: "Everyday wireless headphones with noise cancelling, 40 hours of battery and five real buttons.",
    description: [
      "The Halde Atelier is the pair to leave on a hook by the door. It does the ordinary things well: " +
        "40 mm drivers with a warm, easy tuning, noise cancelling you switch on or off, and a battery that " +
        "lasts 40 hours with it on.",
      "Halde skipped the app and the touch surface. Five buttons on the cups do everything: power, volume " +
        "up and down, play and pause, and noise cancelling. Each has its own shape, so you learn them by feel " +
        "in a day.",
      "The ear pads twist off for washing or replacement, and a 3.5 mm cable is in the box for the days you " +
        "forget to charge. The Atelier plays SBC and AAC over Bluetooth, which covers every phone, but it " +
        "has no aptX or LDAC.",
    ],
    priceCents: 18_900,
    publishedDaysAgo: 26,
    demand: 7,
    materials: "Polycarbonate cups, steel stems and split headband, fabric-covered memory-foam pads",
    dimensions: "172 × 170 × 78 mm",
    weightGrams: 262,
    specs: [
      { group: "Sound", label: "Driver", value: "40 mm dynamic" },
      { group: "Sound", label: "Frequency response", value: "20 Hz–20 kHz" },
      { group: "Sound", label: "Noise cancelling", value: "On or off, 2 microphones per cup, transparency mode" },
      { group: "Battery", label: "Battery life", value: "40 hours with noise cancelling, 55 hours without" },
      { group: "Battery", label: "Charging", value: "USB-C, full in 2 hours; 10 minutes gives 4 hours" },
      { group: "Connectivity", label: "Bluetooth", value: "5.3 with multipoint for 2 devices" },
      { group: "Connectivity", label: "Codecs", value: "SBC, AAC" },
      { group: "Connectivity", label: "Wired", value: "3.5 mm analogue" },
      { group: "Build", label: "Controls", value: "Five buttons, each a different shape" },
      { group: "Build", label: "Ear pads", value: "Twist-off, with washable fabric covers" },
      { group: "In the box", label: "Included", value: "USB-C cable, 3.5 mm cable, cotton bag" },
    ],
    highlights: [
      "Noise cancelling with a plain on and off",
      "40 hours per charge with noise cancelling on",
      "Five buttons and no app",
      "Twist-off ear pads with washable covers",
      "3.5 mm cable for wired listening",
    ],
    faqs: [
      {
        question: "Is there an app?",
        answer:
          "No. Everything is set with the buttons, including pairing a second device. There is nothing to " +
          "install or update.",
      },
      {
        question: "How good is the noise cancelling?",
        answer:
          "It takes the edge off traffic, trains and office hum. It is a single-strength system with two " +
          "microphones per cup, so it does less with voices than the Sotto One.",
      },
      {
        question: "How do I wash the ear pads?",
        answer:
          "Twist the pad a quarter turn to release it, slide the fabric cover off the foam and wash it by " +
          "hand in lukewarm water. Let it dry fully before you refit it.",
      },
      {
        question: "Which codecs does it support?",
        answer: "SBC and AAC. iPhones use AAC, and Android phones use AAC or SBC. There is no aptX or LDAC.",
      },
      {
        question: "Can two devices stay connected?",
        answer: "Yes, two at a time. Hold the play button for three seconds to pair the second one.",
      },
    ],
    tags: ["wireless", "noise cancelling", "over-ear", "bluetooth", "everyday"],
    seoTitle: "Halde Atelier everyday wireless headphones",
    seoDescription:
      "Everyday wireless headphones with noise cancelling, 40 hours of battery, five physical buttons and " +
      "washable ear pads. In Bone, Black and Rust.",
    colorways: [
      {
        key: "bone",
        bodyFinish: "matte",
        accent: ["#a9acb0", "brushed-metal"],
        soft: ["#cfc6b4", "fabric"],
        detail: "#9a4a2f",
      },
      {
        key: "black",
        bodyFinish: "matte",
        accent: ["#2e2e30", "satin"],
        soft: ["#1d1d1e", "fabric"],
        detail: "#e6dfd1",
      },
      {
        key: "rust",
        bodyFinish: "matte",
        accent: ["#6f3421", "satin"],
        soft: ["#7a3a25", "fabric"],
        detail: "#e6dfd1",
      },
    ],
    model: { family: "over-ear", params: { cupShape: "round", band: "split", yoke: "stem" } },
  },
];
