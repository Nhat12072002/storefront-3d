/**
 * Speakers (category "speakers"): bookshelf and tower pairs, a studio monitor, a soundbar, a tabletop
 * radio and portable speakers. 3D families "bookshelf-speaker", "soundbar" and "portable-speaker".
 * Identifiers, colours, options, prices and model params follow docs/CATALOG-PLAN.md.
 */
import type { SeedProduct } from "./types";

export const SPEAKERS: readonly SeedProduct[] = [
  {
    slug: "nordhavn-b2",
    name: "Nordhavn B2",
    brand: "nordhavn",
    category: "speakers",
    skuCode: "B2",
    tagline: "Active bookshelf speakers with a built-in phono stage, in two sizes.",
    description: [
      "The Nordhavn B2 is a pair of two-way bookshelf speakers with the amplifier built in. The left speaker " +
        "holds the amplifier and every input, and the right speaker connects to it with the speaker cable in " +
        "the box. Plug in a turntable, a television or a phone and there is nothing else to buy.",
      "The phono input has its own moving-magnet preamp, so a turntable without one connects directly. Next " +
        "to it sit a line input, optical and HDMI ARC for a television, and Bluetooth 5.3 with aptX HD. A small " +
        "remote sets the volume and the input, and a switch on the back trims the bass when the speakers stand " +
        "close to a wall.",
      "The B2 comes in two sizes. The 5.25 in pair has 2 × 60 W and suits a desk or a small room. The 6.5 in " +
        "pair has 2 × 100 W and a larger cabinet, and its bass reaches about 6 Hz lower, enough for a living " +
        "room. Both share the same 25 mm silk-dome tweeter.",
    ],
    priceCents: 69_900,
    isFeatured: true,
    publishedDaysAgo: 540,
    demand: 9,
    secondUnitChance: 0.02,
    materials:
      "Walnut veneer or lacquered MDF cabinets, aluminium baffle trim, paper-cone woofers, silk-dome tweeters",
    dimensions: "5.25 in: 280 × 175 × 230 mm; 6.5 in: 330 × 205 × 265 mm (each speaker)",
    weightGrams: 9_600,
    specs: [
      { group: "Sound", label: "Design", value: "Two-way, bass reflex with a rear port" },
      { group: "Sound", label: "Woofer", value: "5.25 in or 6.5 in paper cone" },
      { group: "Sound", label: "Tweeter", value: "25 mm silk dome" },
      { group: "Sound", label: "Frequency response", value: "48 Hz–22 kHz (5.25 in), 42 Hz–22 kHz (6.5 in)" },
      { group: "Amplifier", label: "Power", value: "2 × 60 W (5.25 in), 2 × 100 W (6.5 in), class D" },
      { group: "Amplifier", label: "Phono stage", value: "Moving magnet, can be switched off" },
      { group: "Connectivity", label: "Inputs", value: "Phono, line (RCA), optical, HDMI ARC, USB-C audio" },
      { group: "Connectivity", label: "Bluetooth", value: "5.3 with AAC and aptX HD" },
      { group: "Connectivity", label: "Outputs", value: "Subwoofer out" },
      { group: "Build", label: "Cabinets", value: "Walnut veneer, or MDF lacquered black or white" },
      { group: "Build", label: "Weight", value: "4.8 kg per speaker (5.25 in), 6.4 kg per speaker (6.5 in)" },
      { group: "In the box", label: "Included", value: "4 m speaker cable, remote control, HDMI cable, power cable" },
    ],
    highlights: [
      "Amplifier and phono stage built in",
      "Inputs for a turntable, a television and Bluetooth",
      "Two sizes: 5.25 in or 6.5 in woofers",
      "Bass switch for speakers near a wall",
      "Remote control for volume and input",
    ],
    faqs: [
      {
        question: "Which size should I choose?",
        answer:
          "The 5.25 in pair suits a desk, a bedroom or a room up to about 20 m². The 6.5 in pair plays louder " +
          "with deeper bass and suits living rooms up to about 35 m². On a desk less than a metre from you, the " +
          "smaller pair sounds more even.",
      },
      {
        question: "Can I connect a turntable directly?",
        answer:
          "Yes. Set the switch next to the phono input to Phono for a turntable without a preamp. Use Line for " +
          "a turntable that has its own, such as the Okuri TT-1 with its phono stage switched on.",
      },
      {
        question: "How do I connect a television?",
        answer:
          "Use the HDMI ARC input; the television's remote then sets the volume. Optical works too when the " +
          "television has no ARC port.",
      },
      {
        question: "Do both speakers need power?",
        answer:
          "No. Only the left speaker plugs into the wall. The right speaker is passive and connects with the " +
          "4 m speaker cable.",
      },
      {
        question: "Can I add a subwoofer?",
        answer:
          "Yes, through the subwoofer output. Most rooms do not need one with the 6.5 in pair; on a desk, the " +
          "5.25 in pair gains weight from one.",
      },
    ],
    tags: ["bookshelf", "active speakers", "stereo pair", "phono", "bluetooth", "hdmi arc"],
    seoTitle: "Nordhavn B2 active bookshelf speakers",
    seoDescription:
      "Active two-way bookshelf speakers with a built-in phono stage, HDMI ARC and Bluetooth. A pair with " +
      "5.25 in or 6.5 in woofers, in Walnut, Black and White.",
    colorways: [
      {
        key: "walnut",
        bodyFinish: "wood",
        accent: ["#1d1d1e", "matte"],
        soft: ["#2b2b2d", "fabric"],
        detail: "#c8b48a",
      },
      {
        key: "black",
        bodyFinish: "satin",
        accent: ["#2e2e30", "matte"],
        soft: ["#1f1f20", "fabric"],
        detail: "#b9bbbe",
      },
      {
        key: "white",
        bodyFinish: "satin",
        accent: ["#d9d7d0", "matte"],
        soft: ["#cfcdc6", "fabric"],
        detail: "#2e2e30",
      },
    ],
    option: {
      kind: "size",
      values: [
        { label: "5.25 in", skuCode: "525" },
        { label: "6.5 in", skuCode: "650", priceCents: 89_900 },
      ],
    },
    model: { family: "bookshelf-speaker", params: { format: "bookshelf", drivers: 2, pair: true } },
    stockExceptions: [{ colorKey: "white", optionLabel: "6.5 in", quantity: 0 }],
  },
  {
    slug: "nordhavn-t5",
    name: "Nordhavn T5",
    brand: "nordhavn",
    category: "speakers",
    skuCode: "T5",
    tagline: "Three-way floorstanding speakers with bass to 34 Hz, sold as a pair.",
    description: [
      "The Nordhavn T5 is the tower of the range and the one Nordhavn without an amplifier inside. Each " +
        "speaker stands just over a metre tall and holds three drivers: a 25 mm silk-dome tweeter, a 130 mm " +
        "midrange and a 200 mm woofer with a bass port at the back.",
      "A large cabinet lets the T5 play low and stay relaxed at levels that make bookshelf speakers strain. " +
        "Bass reaches 34 Hz without a subwoofer. The cabinet is braced inside every 20 cm and stands on an " +
        "aluminium plinth with adjustable spikes and floor protectors.",
      "At 89 dB sensitivity and 6 Ω the T5 is easy to drive. Any amplifier from 40 W per channel works well, " +
        "including the Okuri A-1 and the valve Okuri Hikari. The pair ships in two boxes and takes two people " +
        "to unpack.",
    ],
    priceCents: 189_900,
    publishedDaysAgo: 310,
    demand: 1.2,
    materials:
      "Walnut veneer or black piano lacquer over braced MDF, aluminium plinth, steel spikes, paper and silk drivers",
    dimensions: "1020 × 210 × 320 mm per speaker, including the plinth",
    weightGrams: 42_000,
    specs: [
      { group: "Sound", label: "Design", value: "Three-way, bass reflex with a rear port" },
      { group: "Sound", label: "Drivers", value: "25 mm silk-dome tweeter, 130 mm midrange, 200 mm woofer" },
      { group: "Sound", label: "Frequency response", value: "34 Hz–24 kHz" },
      { group: "Sound", label: "Sensitivity", value: "89 dB (2.83 V, 1 m)" },
      { group: "Sound", label: "Impedance", value: "6 Ω nominal, 3.8 Ω minimum" },
      { group: "Amplifier", label: "Recommended power", value: "40–200 W per channel" },
      { group: "Connectivity", label: "Terminals", value: "Bi-wire binding posts with links" },
      { group: "Build", label: "Cabinet", value: "Braced MDF in walnut veneer or piano lacquer" },
      { group: "Build", label: "Feet", value: "Aluminium plinth with spikes and floor protectors" },
      { group: "Build", label: "Weight", value: "21 kg per speaker" },
      { group: "In the box", label: "Included", value: "Spikes, floor protectors, magnetic grilles, foam port plugs" },
    ],
    highlights: [
      "Three drivers per speaker, bass to 34 Hz",
      "Easy to drive: 89 dB and 6 Ω",
      "Braced cabinet on an aluminium plinth",
      "Bi-wire terminals",
      "Walnut veneer or black piano lacquer",
    ],
    faqs: [
      {
        question: "Do they need an amplifier?",
        answer:
          "Yes. The T5 is passive. Any stereo amplifier with 40 W per channel or more drives it well; the " +
          "Okuri A-1 and the Okuri Hikari are both good matches.",
      },
      {
        question: "How much room do they need?",
        answer:
          "Place them at least 40 cm from the wall behind them and 2 to 3 m apart. Closer to the wall the bass " +
          "grows; the foam plugs in the box rein it in when there is no other place for them.",
      },
      {
        question: "Should I bi-wire them?",
        answer:
          "It is optional. With one pair of cables, leave the links in place. Bi-wiring with two cables per " +
          "speaker makes a small difference at most.",
      },
      {
        question: "Can I connect a turntable?",
        answer:
          "Through an amplifier with a phono input, such as the Okuri A-1. A turntable cannot drive passive " +
          "speakers on its own.",
      },
      {
        question: "How are they delivered?",
        answer:
          "In two boxes of about 26 kg each, carried to your door. Unpacking and placing them takes two people.",
      },
    ],
    tags: ["floorstanding", "tower", "passive speakers", "stereo pair", "hi-fi"],
    seoTitle: "Nordhavn T5 floorstanding speakers",
    seoDescription:
      "Three-way floorstanding speakers with bass to 34 Hz, 89 dB sensitivity and bi-wire terminals. " +
      "A pair in Walnut or Black.",
    colorways: [
      {
        key: "walnut",
        bodyFinish: "wood",
        accent: ["#a9acb0", "brushed-metal"],
        soft: ["#2b2b2d", "fabric"],
        detail: "#c8b48a",
      },
      {
        key: "black",
        bodyFinish: "gloss",
        accent: ["#55575a", "brushed-metal"],
        soft: ["#1f1f20", "fabric"],
        detail: "#b9bbbe",
      },
    ],
    model: { family: "bookshelf-speaker", params: { format: "tower", drivers: 3, pair: true } },
  },
  {
    slug: "nordhavn-m1",
    name: "Nordhavn M1",
    brand: "nordhavn",
    category: "speakers",
    skuCode: "M1",
    tagline: "Active studio monitor with balanced inputs and room switches, sold singly.",
    description: [
      "The Nordhavn M1 is a studio monitor for desks and small control rooms. A 130 mm woofer and a 25 mm " +
        "tweeter in a shallow waveguide each have their own amplifier, 70 W and 30 W, and the crossover works " +
        "on the signal before it reaches them.",
      "Three switches on the back adapt the speaker to where it stands: one for a desk, one for a nearby wall " +
        "and one for treble. Each setting is printed beside its switch, so two monitors are easy to match by eye.",
      "The M1 is sold singly, so you can replace one speaker or build a surround setup. For stereo, order two. " +
        "Balanced XLR and TRS inputs connect to an audio interface, and an RCA input takes a DAC such as the " +
        "Sotto Link.",
    ],
    priceCents: 39_900,
    publishedDaysAgo: 460,
    demand: 1.8,
    secondUnitChance: 0.75,
    materials: "MDF cabinet in a matt lacquer, aluminium waveguide, paper-cone woofer, fabric-dome tweeter",
    dimensions: "275 × 180 × 230 mm",
    weightGrams: 5_400,
    specs: [
      { group: "Sound", label: "Design", value: "Two-way, bi-amplified, front bass port" },
      { group: "Sound", label: "Drivers", value: "130 mm paper-cone woofer, 25 mm fabric-dome tweeter in a waveguide" },
      { group: "Sound", label: "Frequency response", value: "45 Hz–25 kHz (±3 dB)" },
      { group: "Sound", label: "Maximum level", value: "108 dB peak at 1 m" },
      { group: "Amplifier", label: "Power", value: "70 W woofer, 30 W tweeter, class D" },
      { group: "Connectivity", label: "Inputs", value: "XLR and TRS balanced, RCA unbalanced" },
      { group: "Build", label: "Room controls", value: "Desk, wall and treble switches" },
      { group: "Build", label: "Mounting", value: "M8 thread in the base for stands and wall brackets" },
      { group: "Build", label: "Standby", value: "After 30 minutes without signal; wakes when audio returns" },
      { group: "In the box", label: "Included", value: "Power cable, four rubber pads" },
    ],
    highlights: [
      "Bi-amplified: 70 W woofer, 30 W tweeter",
      "Desk, wall and treble switches",
      "Balanced XLR and TRS inputs",
      "Front port, so it can stand near a wall",
      "Sold singly; order two for stereo",
    ],
    faqs: [
      {
        question: "Is the price for one speaker or a pair?",
        answer: "For one speaker. Most people order two for stereo.",
      },
      {
        question: "Can I connect it to a computer without an audio interface?",
        answer:
          "Yes, through a DAC with a line output such as the Sotto Link. Connect it to the RCA inputs and set the " +
          "volume on the DAC.",
      },
      {
        question: "Is there Bluetooth?",
        answer: "No. The M1 has wired inputs only. For Bluetooth, look at the Nordhavn B2.",
      },
      {
        question: "How do I set the room switches?",
        answer:
          "On a desk, switch Desk on: it evens out a dip in the upper bass caused by reflections from the desk. " +
          "Within 50 cm of a wall, switch Wall on to reduce the bass. Leave treble at 0 unless the room sounds harsh.",
      },
    ],
    tags: ["studio monitor", "active speakers", "monitoring", "studio", "reference"],
    seoTitle: "Nordhavn M1 active studio monitor",
    seoDescription:
      "Bi-amplified two-way studio monitor with balanced XLR and TRS inputs and room switches. Sold singly, " +
      "in Black or White.",
    colorways: [
      {
        key: "black",
        bodyFinish: "matte",
        accent: ["#2e2e30", "satin"],
        soft: ["#1f1f20", "fabric"],
        detail: "#2456d6",
      },
      {
        key: "white",
        bodyFinish: "matte",
        accent: ["#d9d7d0", "satin"],
        soft: ["#cfcdc6", "fabric"],
        detail: "#2456d6",
      },
    ],
    model: { family: "bookshelf-speaker", params: { format: "monitor", drivers: 2, pair: false } },
  },
  {
    slug: "nordhavn-line",
    name: "Nordhavn Line",
    brand: "nordhavn",
    category: "speakers",
    skuCode: "LINE",
    tagline: "A 65 mm soundbar in wool-blend fabric, 80 cm or 120 cm long.",
    description: [
      "The Nordhavn Line is 65 mm tall, low enough to sit in front of a television on its stand without " +
        "covering the bottom of the picture. It is wrapped in a wool-blend fabric with aluminium end caps, so " +
        "from the sofa it reads as furniture more than electronics.",
      "The Compact 80 cm model has five drivers and the Full 120 cm model has seven, including two 100 mm " +
        "woofers that make a separate subwoofer unnecessary in most rooms. Two drivers at the ends face outward " +
        "and spread the sound wider than the bar itself.",
      "One HDMI eARC cable connects it to the television, whose remote then sets the volume. A speech mode " +
        "lifts voices without raising the music, and a night mode holds back loud effects after dark. Bluetooth " +
        "and optical inputs cover everything else.",
    ],
    priceCents: 54_900,
    publishedDaysAgo: 210,
    demand: 3.2,
    materials: "Wool-blend fabric over an MDF and aluminium frame, aluminium end caps",
    dimensions: "Compact 800 × 65 × 95 mm; Full 1200 × 65 × 95 mm",
    weightGrams: 3_200,
    specs: [
      { group: "Sound", label: "Drivers", value: "Compact: 3 × 50 mm and 2 × 19 mm; Full: adds 2 × 100 mm woofers" },
      { group: "Sound", label: "Formats", value: "Dolby Digital and PCM up to 5.1" },
      { group: "Sound", label: "Modes", value: "Speech, night" },
      { group: "Amplifier", label: "Power", value: "Compact 120 W, Full 200 W" },
      { group: "Connectivity", label: "Inputs", value: "HDMI eARC, optical, Bluetooth 5.3" },
      { group: "Connectivity", label: "Outputs", value: "Subwoofer out" },
      { group: "Build", label: "Height", value: "65 mm" },
      { group: "Build", label: "Weight", value: "Compact 3.2 kg, Full 4.6 kg" },
      { group: "Build", label: "Mounting", value: "Stands on rubber feet or hangs from the bracket in the box" },
      { group: "In the box", label: "Included", value: "HDMI cable, wall bracket, remote control, power cable" },
    ],
    highlights: [
      "65 mm tall: fits under most televisions",
      "Two lengths: 80 cm and 120 cm",
      "Speech mode and night mode",
      "Your television's remote sets the volume",
      "Wool-blend fabric with aluminium end caps",
    ],
    faqs: [
      {
        question: "Which length should I choose?",
        answer:
          "Pick the length closest to the width of your screen. The Compact suits screens up to 55 in; the Full " +
          "suits 55 in and larger and has noticeably more bass.",
      },
      {
        question: "Does it support Dolby Atmos?",
        answer:
          "No. The Line decodes Dolby Digital and PCM up to 5.1 and spreads them across the front. It has no " +
          "drivers that fire upward.",
      },
      {
        question: "Do I need a subwoofer?",
        answer:
          "The Full model has two woofers built in and rarely needs one. The Compact gains a lot from a " +
          "subwoofer for films; any active subwoofer connects to its output.",
      },
      {
        question: "Can I mount it on the wall?",
        answer: "Yes. The bracket is in the box and holds the bar 20 mm from the wall.",
      },
      {
        question: "Will my television's remote control it?",
        answer:
          "Yes, over HDMI eARC or ARC with HDMI-CEC switched on in the television's settings. Over optical, use " +
          "the remote that comes with the Line.",
      },
    ],
    tags: ["soundbar", "television", "hdmi arc", "bluetooth", "home cinema"],
    seoTitle: "Nordhavn Line soundbar",
    seoDescription:
      "A 65 mm soundbar in wool-blend fabric with HDMI eARC and speech and night modes. 80 cm or 120 cm long, " +
      "in Stone or Graphite.",
    colorways: [
      {
        key: "stone",
        bodyFinish: "matte",
        accent: ["#a9acb0", "brushed-metal"],
        soft: ["#bfbcb3", "fabric"],
        detail: "#f2f1ed",
      },
      {
        key: "graphite",
        bodyFinish: "matte",
        accent: ["#55575a", "brushed-metal"],
        soft: ["#3a3a3c", "fabric"],
        detail: "#f2f1ed",
      },
    ],
    option: {
      kind: "size",
      values: [
        { label: "Compact 80 cm", skuCode: "80" },
        { label: "Full 120 cm", skuCode: "120", priceCents: 74_900 },
      ],
    },
    model: { family: "soundbar", params: { fabric: true } },
  },
  {
    slug: "calder-can",
    name: "Calder Can",
    brand: "calder",
    category: "speakers",
    skuCode: "CAN",
    tagline: "Portable speaker with 360° sound, an IP67 rating and 20 hours of battery.",
    description: [
      "The Calder Can is the size of a drinks can, a little taller and a lot heavier. A 48 mm driver fires " +
        "upward into a cone that spreads the sound in every direction, and a passive radiator underneath fills " +
        "in the bass. Set it in the middle of a table and everyone hears the same thing.",
      "It is rated IP67: dust cannot get in and it survives half an hour a metre under water. Sand, rain and a " +
        "drop into a lake do it no harm. The woven strap has a metal clip for a bag handle or a branch.",
      "A charge lasts 20 hours at moderate volume. Two Cans pair into a stereo set with a long press on both " +
        "Bluetooth buttons, and the USB-C port can also give a phone some charge when it runs low.",
    ],
    priceCents: 17_900,
    publishedDaysAgo: 395,
    demand: 8,
    secondUnitChance: 0.14,
    materials: "Silicone-coated aluminium shell, steel grille, woven polyester strap",
    dimensions: "80 mm diameter × 180 mm",
    weightGrams: 560,
    specs: [
      { group: "Sound", label: "Drivers", value: "48 mm full-range facing up, passive radiator" },
      { group: "Sound", label: "Dispersion", value: "360°" },
      { group: "Sound", label: "Amplifier", value: "15 W" },
      { group: "Sound", label: "Frequency response", value: "65 Hz–20 kHz" },
      { group: "Battery", label: "Battery life", value: "20 hours at moderate volume" },
      { group: "Battery", label: "Charging", value: "USB-C, full in 3 hours; can charge a phone" },
      { group: "Connectivity", label: "Bluetooth", value: "5.3, range about 30 m outdoors" },
      { group: "Connectivity", label: "Stereo", value: "Two Cans pair as left and right" },
      { group: "Build", label: "Water resistance", value: "IP67" },
      { group: "Build", label: "Strap", value: "Woven, with a metal clip" },
      { group: "In the box", label: "Included", value: "USB-C cable" },
    ],
    highlights: [
      "360° sound from one upward-facing driver",
      "IP67: dust-tight and waterproof to 1 m",
      "20 hours per charge",
      "Two Cans pair into a stereo set",
      "Woven strap with a metal clip",
    ],
    faqs: [
      {
        question: "Does it float?",
        answer:
          "No, it sinks: it is waterproof, not buoyant. Clip the strap to something when you take it out on a boat.",
      },
      {
        question: "How do I pair two Cans for stereo?",
        answer:
          "Hold the Bluetooth button on both speakers for three seconds. They find each other first and then " +
          "appear on your phone as one speaker, left and right.",
      },
      {
        question: "Can I take calls on it?",
        answer: "No. The Can has no microphone; it plays music and podcasts.",
      },
      {
        question: "How loud does it go?",
        answer:
          "About 88 dB at a metre: enough for a picnic or a small room. For a garden party the Calder Lantern " +
          "goes louder and deeper.",
      },
      {
        question: "Can I leave it on the charger?",
        answer: "Yes. It stops charging at 100% and tops up as needed, so leaving it plugged in does no harm.",
      },
    ],
    tags: ["portable", "bluetooth", "waterproof", "outdoor", "360 sound"],
    seoTitle: "Calder Can portable waterproof speaker",
    seoDescription:
      "Portable Bluetooth speaker with 360° sound, an IP67 rating, 20 hours of battery and stereo pairing. " +
      "In Moss, Clay, Ink and Stone.",
    colorways: [
      {
        key: "moss",
        bodyFinish: "matte",
        accent: ["#47523c", "matte"],
        soft: ["#3b4433", "fabric"],
        detail: "#e6dfd1",
      },
      {
        key: "clay",
        bodyFinish: "matte",
        accent: ["#8f4d38", "matte"],
        soft: ["#7d4331", "fabric"],
        detail: "#e6dfd1",
      },
      {
        key: "ink",
        bodyFinish: "matte",
        accent: ["#151d30", "matte"],
        soft: ["#18213a", "fabric"],
        detail: "#b5654a",
      },
      {
        key: "stone",
        bodyFinish: "matte",
        accent: ["#a9acb0", "matte"],
        soft: ["#8f8c84", "fabric"],
        detail: "#b5654a",
      },
    ],
    model: { family: "portable-speaker", params: { shape: "cylinder", strap: true } },
  },
  {
    slug: "calder-lantern",
    name: "Calder Lantern",
    brand: "calder",
    category: "speakers",
    skuCode: "LANTERN",
    tagline: "Portable speaker with a carry handle, a dimmable light and 24 hours of battery.",
    description: [
      "The Calder Lantern carries like a camping lantern and has the light to match: the top holds a warm LED " +
        "ring that dims from reading light to a low glow. The leather handle folds flat when the speaker stands " +
        "on a table.",
      "Two 50 mm drivers face outward around the body and a 90 mm woofer faces down at the surface below, " +
        "which turns a table or a deck into part of the speaker. It plays louder and deeper than the Calder Can " +
        "and fills a garden or a large room.",
      "The battery lasts 24 hours with the light off and about 12 with the light at half. The body is IP65: " +
        "safe in rain and dust, but not for dunking. Two Lanterns pair into a stereo set.",
    ],
    priceCents: 24_900,
    publishedDaysAgo: 19,
    demand: 10,
    secondUnitChance: 0.05,
    materials: "Anodised aluminium body, polycarbonate light diffuser, vegetable-tanned leather handle",
    dimensions: "140 mm diameter × 235 mm with the handle up",
    weightGrams: 1_350,
    specs: [
      { group: "Sound", label: "Drivers", value: "2 × 50 mm full-range, 90 mm woofer facing down" },
      { group: "Sound", label: "Dispersion", value: "360°" },
      { group: "Sound", label: "Amplifier", value: "30 W" },
      { group: "Sound", label: "Frequency response", value: "50 Hz–20 kHz" },
      { group: "Light", label: "Light", value: "Warm-white LED ring, 2700 K, dimmable" },
      { group: "Battery", label: "Battery life", value: "24 hours with the light off, about 12 with the light at half" },
      { group: "Battery", label: "Charging", value: "USB-C, full in 4 hours" },
      { group: "Connectivity", label: "Bluetooth", value: "5.3 with stereo pairing" },
      { group: "Build", label: "Water resistance", value: "IP65" },
      { group: "Build", label: "Handle", value: "Leather, folds flat" },
      { group: "In the box", label: "Included", value: "USB-C cable" },
    ],
    highlights: [
      "Dimmable warm light in the top",
      "Woofer faces down and uses the table as a sounding board",
      "24 hours per charge with the light off",
      "IP65 against rain and dust",
      "Leather handle that folds flat",
    ],
    faqs: [
      {
        question: "Can I use the light without music?",
        answer:
          "Yes. The light and the speaker switch on separately, and the light alone runs for about 40 hours at " +
          "half brightness.",
      },
      {
        question: "Is it waterproof?",
        answer:
          "It is rated IP65: rain and splashes are fine, but it must not go under water. For the beach or a boat " +
          "the Calder Can is the better choice.",
      },
      {
        question: "How does it compare with the Calder Can?",
        answer:
          "The Lantern is larger and plays about twice as loud, with deeper bass and a light. The Can is smaller, " +
          "lighter and fully waterproof.",
      },
      {
        question: "Does the leather handle cope with rain?",
        answer:
          "Yes. Vegetable-tanned leather darkens when wet and dries back. A little leather balm once a year keeps " +
          "it supple.",
      },
    ],
    tags: ["portable", "bluetooth", "outdoor", "light", "360 sound"],
    seoTitle: "Calder Lantern portable speaker with light",
    seoDescription:
      "Portable Bluetooth speaker with a dimmable warm light, a downward-facing woofer, IP65 and 24 hours of " +
      "battery. In Clay or Ink.",
    colorways: [
      {
        key: "clay",
        bodyFinish: "matte",
        accent: ["#8f4d38", "satin"],
        soft: ["#5a3424", "leather"],
        detail: "#f0d9a8",
      },
      {
        key: "ink",
        bodyFinish: "matte",
        accent: ["#151d30", "satin"],
        soft: ["#6b4a33", "leather"],
        detail: "#f0d9a8",
      },
    ],
    model: { family: "portable-speaker", params: { shape: "lantern", strap: true } },
  },
  {
    slug: "sotto-radio",
    name: "Sotto Radio",
    brand: "sotto",
    category: "speakers",
    skuCode: "RADIO",
    tagline: "Tabletop radio and speaker with FM, DAB+, internet radio and six preset buttons.",
    description: [
      "The Sotto Radio is the speaker we keep in the kitchen. It receives FM, DAB+ and internet radio over " +
        "Wi-Fi, and plays from a phone over Bluetooth. Six buttons on the top store your stations, and the dial " +
        "on the front sets the volume.",
      "Inside the aluminium case are two 63 mm drivers for stereo and a 100 mm woofer, with 40 W in all. The " +
        "tuning favours voices, so news and talk stay clear at low volume, and there is enough bass for music " +
        "in a kitchen or a living room.",
      "It runs from the mains, and a built-in battery keeps it playing for 12 hours when you carry it to the " +
        "garden or the bathroom. Two alarms and a sleep timer make it a bedside radio as well.",
    ],
    priceCents: 29_900,
    compareAtCents: 34_900,
    publishedDaysAgo: 300,
    demand: 3,
    secondUnitChance: 0.03,
    materials: "Anodised aluminium case, polyester grille cloth, aluminium dial and buttons",
    dimensions: "260 × 150 × 120 mm",
    weightGrams: 2_300,
    specs: [
      { group: "Sound", label: "Drivers", value: "2 × 63 mm full-range, 100 mm woofer" },
      { group: "Sound", label: "Amplifier", value: "40 W in total" },
      { group: "Sound", label: "Frequency response", value: "55 Hz–20 kHz" },
      { group: "Radio", label: "Bands", value: "FM, DAB+, internet radio" },
      { group: "Radio", label: "Presets", value: "6 buttons on the top" },
      { group: "Connectivity", label: "Bluetooth", value: "5.3 with AAC" },
      { group: "Connectivity", label: "Wi-Fi", value: "2.4 and 5 GHz" },
      { group: "Connectivity", label: "Other", value: "3.5 mm input" },
      { group: "Battery", label: "Battery life", value: "12 hours away from the mains" },
      { group: "Build", label: "Display", value: "Monochrome, dims at night" },
      { group: "Build", label: "Clock", value: "Two alarms, sleep timer" },
      { group: "In the box", label: "Included", value: "Power cable" },
    ],
    highlights: [
      "FM, DAB+ and internet radio",
      "Six preset buttons and a volume dial",
      "Stereo drivers and a 100 mm woofer",
      "12 hours on the built-in battery",
      "Two alarms, a sleep timer and a display that dims",
    ],
    faqs: [
      {
        question: "Do I need Wi-Fi?",
        answer:
          "Only for internet radio. FM, DAB+ and Bluetooth work anywhere, including on battery in the garden.",
      },
      {
        question: "Is DAB+ broadcast where I live?",
        answer:
          "DAB+ covers most of Europe and Australia. In North America the Radio uses FM and internet radio, " +
          "because DAB+ is not broadcast there.",
      },
      {
        question: "Can I group it with other speakers?",
        answer:
          "No. It plays its own radio or one phone at a time over Bluetooth. It is not a multi-room speaker.",
      },
      {
        question: "How do I store a preset?",
        answer: "Tune to the station, then hold one of the six buttons until the display says Stored.",
      },
      {
        question: "Does it work as an alarm clock?",
        answer:
          "Yes. It has two alarms that wake you with radio or a tone, and at night the display dims to a faint glow.",
      },
    ],
    tags: ["radio", "dab", "fm", "tabletop", "bluetooth", "kitchen"],
    seoTitle: "Sotto Radio tabletop radio and speaker",
    seoDescription:
      "Tabletop radio with FM, DAB+ and internet radio, six preset buttons, stereo sound and a 12-hour battery. " +
      "In Stone, Graphite and Blueprint.",
    colorways: [
      {
        key: "stone",
        bodyFinish: "satin",
        accent: ["#a9acb0", "brushed-metal"],
        soft: ["#b9b5aa", "fabric"],
        detail: "#2456d6",
      },
      {
        key: "graphite",
        bodyFinish: "satin",
        accent: ["#b9bbbe", "brushed-metal"],
        soft: ["#2a2a2c", "fabric"],
        detail: "#2456d6",
      },
      {
        key: "blueprint",
        bodyFinish: "satin",
        accent: ["#b9bbbe", "brushed-metal"],
        soft: ["#1c2c5e", "fabric"],
        detail: "#f2f1ed",
      },
    ],
    model: { family: "portable-speaker", params: { shape: "brick", strap: false } },
  },
];
