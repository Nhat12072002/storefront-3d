/**
 * Turntables and hi-fi electronics (category "hi-fi"). 3D families "turntable" and "amplifier".
 * Identifiers, colours, prices and model params follow docs/CATALOG-PLAN.md.
 */
import type { SeedProduct } from "./types";

export const HIFI: readonly SeedProduct[] = [
  {
    slug: "okuri-tt1",
    name: "Okuri TT-1",
    brand: "okuri",
    category: "hi-fi",
    skuCode: "TT1",
    tagline: "Belt-drive turntable on a solid plinth, with the cartridge fitted and a phono stage built in.",
    description: [
      "The Okuri TT-1 is a belt-drive turntable built around one heavy slab: solid walnut, or MDF lacquered " +
        "black or white. The motor stands apart from the platter and turns it with a round belt, which keeps " +
        "motor vibration away from the record.",
      "It arrives ready to play. The moving-magnet cartridge is fitted and aligned in Kyoto, and the tracking " +
        "force and anti-skate are set for it. Put the platter on, loop the belt over the pulley and lower the arm.",
      "A switch at the back turns the built-in phono stage on or off. On, the TT-1 connects to any amplifier " +
        "input or to active speakers. Off, it sends the raw signal to an amplifier with its own phono stage. " +
        "A button changes the speed between 33⅓ and 45 rpm, so the belt never needs moving.",
    ],
    priceCents: 89_900,
    isFeatured: true,
    publishedDaysAgo: 430,
    demand: 3,
    materials: "Solid walnut or lacquered MDF plinth, aluminium platter, aluminium tonearm, felt mat",
    dimensions: "440 × 360 × 125 mm",
    weightGrams: 8_200,
    specs: [
      { group: "Turntable", label: "Drive", value: "Belt, AC synchronous motor" },
      { group: "Turntable", label: "Speeds", value: "33⅓ and 45 rpm, switched electronically" },
      { group: "Turntable", label: "Platter", value: "Aluminium, 1.6 kg, with felt mat" },
      { group: "Turntable", label: "Wow and flutter", value: "0.05% (weighted)" },
      { group: "Tonearm", label: "Arm", value: "9 in straight aluminium arm" },
      { group: "Tonearm", label: "Cartridge", value: "Moving magnet, fitted and aligned" },
      { group: "Tonearm", label: "Tracking force", value: "2.0 g, preset" },
      { group: "Connectivity", label: "Output", value: "RCA, phono or line level by switch" },
      { group: "Connectivity", label: "Phono stage", value: "Built in, can be switched off" },
      { group: "Build", label: "Plinth", value: "Solid walnut, or MDF lacquered black or white" },
      { group: "Build", label: "Feet", value: "Adjustable, with rubber dampers" },
      { group: "In the box", label: "Included", value: "Felt mat, belt, RCA cable with ground wire, 45 rpm adapter, cloth cover" },
    ],
    highlights: [
      "Cartridge fitted and aligned before it ships",
      "Built-in phono stage with an off switch",
      "Belt drive keeps motor vibration off the record",
      "A button switches between 33⅓ and 45 rpm",
      "Solid walnut or lacquered plinth",
    ],
    faqs: [
      {
        question: "Can I connect it to active speakers?",
        answer:
          "Yes. Switch the phono stage on and connect the RCA cable to the speakers' line input. With the " +
          "Nordhavn B2 you can also switch it off and use the B2's own phono input.",
      },
      {
        question: "Is there a dust cover?",
        answer:
          "No. The TT-1 is made to stand open, and a fitted cloth cover in the box keeps dust off between " +
          "records. For a hinged lid, look at the Okuri TT-D.",
      },
      {
        question: "Can I change the cartridge?",
        answer:
          "Yes. The arm takes any cartridge with a standard half-inch mount, and tracking force and anti-skate " +
          "adjust for it.",
      },
      {
        question: "Does it play 78s?",
        answer: "No. The TT-1 plays 33⅓ and 45 rpm. The Okuri TT-D adds 78 rpm.",
      },
      {
        question: "How often should the belt be replaced?",
        answer:
          "Every two to three years, or sooner if the speed drifts or the platter is slow to come up to speed.",
      },
    ],
    tags: ["turntable", "vinyl", "belt drive", "phono stage", "wood"],
    seoTitle: "Okuri TT-1 belt-drive turntable",
    seoDescription:
      "Belt-drive turntable with a fitted moving-magnet cartridge, a switchable phono stage and a solid " +
      "plinth. In Walnut, Black and White.",
    colorways: [
      {
        key: "walnut",
        bodyFinish: "wood",
        accent: ["#b9bbbe", "brushed-metal"],
        soft: ["#1d1d1e", "fabric"],
        detail: "#c8b48a",
      },
      {
        key: "black",
        bodyFinish: "satin",
        accent: ["#b9bbbe", "brushed-metal"],
        soft: ["#2e2e30", "fabric"],
        detail: "#c8b48a",
      },
      {
        key: "white",
        bodyFinish: "satin",
        accent: ["#a9acb0", "brushed-metal"],
        soft: ["#3a3a3c", "fabric"],
        detail: "#2e2e30",
      },
    ],
    model: { family: "turntable", params: { plinth: "slab", drive: "belt", dustCover: false } },
  },
  {
    slug: "okuri-ttd",
    name: "Okuri TT-D",
    brand: "okuri",
    category: "hi-fi",
    skuCode: "TTD",
    tagline: "Direct-drive turntable with quartz lock, three speeds and a hinged dust cover.",
    description: [
      "The Okuri TT-D drives its platter directly: the platter is part of the motor, so there is no belt to " +
        "stretch, and the speed is locked to a quartz reference. It reaches 33⅓ rpm in under a second and " +
        "holds it within 0.01%.",
      "The rounded plinth is cast aluminium over a damped core and stands on four sprung feet. The S-shaped " +
        "tonearm has a detachable headshell, so swapping cartridges takes seconds, and the moving-magnet " +
        "cartridge in the box comes fitted to it.",
      "The TT-D has no phono stage of its own: it connects to an amplifier with a phono input, such as the " +
        "Okuri A-1. It plays 33⅓, 45 and 78 rpm, and a smoked acrylic lid on damped hinges keeps the dust off.",
    ],
    priceCents: 129_900,
    publishedDaysAgo: 240,
    demand: 1.4,
    materials: "Cast aluminium plinth over a damped core, die-cast aluminium platter, rubber mat, smoked acrylic lid",
    dimensions: "453 × 353 × 142 mm with the lid closed",
    weightGrams: 11_800,
    specs: [
      { group: "Turntable", label: "Drive", value: "Direct drive, quartz lock" },
      { group: "Turntable", label: "Speeds", value: "33⅓, 45 and 78 rpm" },
      { group: "Turntable", label: "Start-up", value: "Under 1 second to 33⅓ rpm" },
      { group: "Turntable", label: "Wow and flutter", value: "0.025% (weighted)" },
      { group: "Turntable", label: "Platter", value: "Die-cast aluminium, 2.1 kg, rubber mat" },
      { group: "Tonearm", label: "Arm", value: "S-shaped, detachable headshell" },
      { group: "Tonearm", label: "Cartridge", value: "Moving magnet, fitted" },
      { group: "Connectivity", label: "Output", value: "RCA at phono level, ground terminal" },
      { group: "Build", label: "Plinth", value: "Cast aluminium over a damped core, sprung feet" },
      { group: "Build", label: "Dust cover", value: "Smoked acrylic, damped hinges" },
      { group: "In the box", label: "Included", value: "Headshell with cartridge, rubber mat, RCA cable, 45 rpm adapter, dust cover" },
    ],
    highlights: [
      "Quartz-locked direct drive",
      "33⅓, 45 and 78 rpm",
      "Detachable headshell for quick cartridge swaps",
      "Smoked acrylic lid on damped hinges",
      "Sprung feet isolate the platter from the shelf",
    ],
    faqs: [
      {
        question: "Do I need a phono preamp?",
        answer:
          "Yes, or an amplifier with a phono input such as the Okuri A-1. The TT-D sends a phono-level signal only.",
      },
      {
        question: "Why direct drive?",
        answer:
          "There is no belt to wear or slip, the speed is locked to a quartz clock, and the platter starts and " +
          "stops almost at once. Belt drive, as on the Okuri TT-1, keeps the motor further from the record. Both " +
          "play records very well.",
      },
      {
        question: "Can I play 78 rpm records?",
        answer:
          "Yes, with a stylus made for 78s. The fitted cartridge has a microgroove stylus for 33⅓ and 45 rpm " +
          "records; a second headshell makes switching quick.",
      },
      {
        question: "Can the lid stay closed while it plays?",
        answer: "Yes. Playing with the lid down keeps dust off and does not affect the sound.",
      },
    ],
    tags: ["turntable", "vinyl", "direct drive", "78 rpm", "dust cover"],
    seoTitle: "Okuri TT-D direct-drive turntable",
    seoDescription:
      "Quartz-locked direct-drive turntable with three speeds, a detachable headshell and a hinged dust " +
      "cover. In Silver or Black.",
    colorways: [
      {
        key: "silver",
        bodyFinish: "brushed-metal",
        accent: ["#2e2e30", "satin"],
        soft: ["#1d1d1e", "leather"],
        detail: "#c8b48a",
      },
      {
        key: "black",
        bodyFinish: "satin",
        accent: ["#b9bbbe", "brushed-metal"],
        soft: ["#1d1d1e", "leather"],
        detail: "#c8b48a",
      },
    ],
    model: { family: "turntable", params: { plinth: "rounded", drive: "direct", dustCover: true } },
    stockExceptions: [{ colorKey: "silver", quantity: 0, allowBackorder: true }],
  },
  {
    slug: "okuri-a1",
    name: "Okuri A-1",
    brand: "okuri",
    category: "hi-fi",
    skuCode: "A1",
    tagline: "Integrated amplifier with analogue meters, a phono stage for MM and MC, and a DAC.",
    description: [
      "The Okuri A-1 is a class AB integrated amplifier with 2 × 80 W into 8 Ω and 2 × 120 W into 4 Ω, enough " +
        "for bookshelf speakers and most floorstanders. Two analogue meters on the front show the output, and " +
        "two knobs do the rest: input and volume.",
      "The phono stage takes moving-magnet and moving-coil cartridges, chosen with a switch at the back, so " +
        "every Okuri turntable plugs straight in. Three line inputs serve a CD player, a streamer or a " +
        "television, and a built-in DAC accepts USB, optical and coaxial audio up to 32-bit/384 kHz.",
      "The headphone output on the front drives demanding headphones, including the 300 Ω Okuri Kumo. The " +
        "volume control is motorised, so the aluminium remote turns the real knob. The A-1 is built on a 4 mm " +
        "steel chassis and weighs 14.5 kg.",
    ],
    priceCents: 109_900,
    publishedDaysAgo: 345,
    demand: 1.3,
    materials: "Brushed aluminium front panel, steel chassis, aluminium knobs, glass meter windows",
    dimensions: "430 × 145 × 390 mm",
    weightGrams: 14_500,
    specs: [
      { group: "Amplifier", label: "Power", value: "2 × 80 W into 8 Ω, 2 × 120 W into 4 Ω, class AB" },
      { group: "Amplifier", label: "Distortion", value: "0.005% at 1 kHz, 1 W" },
      { group: "Amplifier", label: "Signal-to-noise ratio", value: "105 dB (line input)" },
      { group: "Inputs", label: "Phono", value: "Moving magnet and moving coil, switchable" },
      { group: "Inputs", label: "Line", value: "3 × RCA" },
      { group: "Inputs", label: "Digital", value: "USB-B, optical, coaxial; up to 32-bit/384 kHz" },
      { group: "Outputs", label: "Speakers", value: "One pair, 4–16 Ω" },
      { group: "Outputs", label: "Headphones", value: "6.35 mm on the front" },
      { group: "Outputs", label: "Pre-out", value: "RCA, for a subwoofer or a power amplifier" },
      { group: "Build", label: "Meters", value: "Two analogue power meters, light dims or turns off" },
      { group: "Build", label: "Remote", value: "Aluminium, turns the motorised volume knob" },
      { group: "In the box", label: "Included", value: "Remote control, power cable, USB cable" },
    ],
    highlights: [
      "2 × 80 W class AB, 2 × 120 W into 4 Ω",
      "Phono stage for MM and MC cartridges",
      "Built-in DAC with USB, optical and coaxial",
      "Headphone output that drives 300 Ω",
      "Analogue meters; the remote turns the real volume knob",
    ],
    faqs: [
      {
        question: "Will it drive my speakers?",
        answer:
          "It drives speakers from 4 to 16 Ω, and most models with a sensitivity above 84 dB reach loud levels " +
          "in a normal room. The Nordhavn T5 is an easy match.",
      },
      {
        question: "Can I connect a television?",
        answer:
          "Yes, through the optical input. The A-1 has no HDMI, so the television's remote cannot set its volume.",
      },
      {
        question: "Can I turn the meters off?",
        answer: "Yes. A button dims the meter lights in two steps or turns them off; the needles keep moving.",
      },
      {
        question: "Does it stream?",
        answer:
          "No. Connect a streamer to a line or digital input, or play from a computer over USB.",
      },
      {
        question: "Which cartridges suit the phono stage?",
        answer:
          "Moving magnet and moving coil. A switch at the back sets the gain and load; the MC setting loads " +
          "the cartridge at 100 Ω, which suits most low-output models.",
      },
    ],
    tags: ["amplifier", "integrated amplifier", "phono stage", "dac", "hi-fi"],
    seoTitle: "Okuri A-1 integrated amplifier",
    seoDescription:
      "Class AB integrated amplifier with 2 × 80 W, analogue meters, an MM and MC phono stage, a DAC and a " +
      "headphone output. In Silver or Black.",
    colorways: [
      {
        key: "silver",
        bodyFinish: "brushed-metal",
        accent: ["#d6d7d9", "polished-metal"],
        soft: ["#1d1d1e", "leather"],
        detail: "#e8b45a",
      },
      {
        key: "black",
        bodyFinish: "satin",
        accent: ["#2e2e30", "brushed-metal"],
        soft: ["#1d1d1e", "leather"],
        detail: "#e8b45a",
      },
    ],
    model: { family: "amplifier", params: { style: "integrated", knobs: 2, meters: true } },
  },
  {
    slug: "okuri-hikari",
    name: "Okuri Hikari",
    brand: "okuri",
    category: "hi-fi",
    skuCode: "HIKARI",
    tagline: "Valve amplifier wired by hand, with 2 × 25 W from four EL34 valves.",
    description: [
      "Hikari means light, and the four EL34 output valves glow amber while it plays. Okuri builds each Hikari " +
        "by hand in Kyoto: the circuit is wired point to point without a circuit board, and the builder signs " +
        "the base plate.",
      "It delivers 2 × 25 W in push-pull, a modest figure that goes a long way with efficient speakers. The " +
        "output transformers are wound in the workshop and have taps for 4 Ω and 8 Ω speakers. A switch " +
        "selects the moving-magnet phono input or one of three line inputs, and a single knob sets the volume.",
      "Valves need some care. The Hikari warms up for 30 seconds before it plays, sets its own bias as the " +
        "valves age, and comes with a steel cage that keeps fingers and pets away from hot glass. Expect to " +
        "replace the output valves every 3,000 to 5,000 hours.",
    ],
    priceCents: 159_900,
    badge: "Hand-built",
    publishedDaysAgo: 160,
    demand: 1.4,
    materials: "Brushed aluminium chassis, steel transformer covers, EL34, 12AX7 and 12AU7 valves, steel valve cage",
    dimensions: "380 × 200 × 330 mm with the cage",
    weightGrams: 17_800,
    specs: [
      { group: "Amplifier", label: "Power", value: "2 × 25 W, push-pull" },
      { group: "Amplifier", label: "Valves", value: "4 × EL34, 2 × 12AX7, 2 × 12AU7" },
      { group: "Amplifier", label: "Frequency response", value: "15 Hz–40 kHz (−1 dB)" },
      { group: "Amplifier", label: "Bias", value: "Automatic" },
      { group: "Inputs", label: "Phono", value: "Moving magnet" },
      { group: "Inputs", label: "Line", value: "3 × RCA" },
      { group: "Outputs", label: "Speakers", value: "One pair, 4 Ω and 8 Ω taps" },
      { group: "Build", label: "Construction", value: "Point-to-point wiring, signed by the builder" },
      { group: "Build", label: "Warm-up", value: "30-second soft start" },
      { group: "In the box", label: "Included", value: "Valve cage, spare fuses, power cable, cotton gloves" },
    ],
    highlights: [
      "Wired by hand, point to point, in Kyoto",
      "2 × 25 W from four EL34 valves",
      "Sets its own bias as the valves age",
      "Phono input for moving-magnet cartridges",
      "4 Ω and 8 Ω speaker taps",
    ],
    faqs: [
      {
        question: "Is 25 W enough?",
        answer:
          "With speakers of 87 dB sensitivity or more, yes, for normal listening in a living room. The Nordhavn " +
          "T5 at 89 dB is a good match. Very insensitive speakers are better served by the Okuri A-1.",
      },
      {
        question: "How long do the valves last?",
        answer:
          "The small 12AX7 and 12AU7 valves last 10,000 hours or more. The EL34 output valves last 3,000 to " +
          "5,000 hours; replace all four at once with a matched set.",
      },
      {
        question: "Can I use it without the cage?",
        answer:
          "Yes, the cage lifts off. Keep it on when children or pets are around: the valves get hot enough to burn.",
      },
      {
        question: "What does hand-built mean here?",
        answer:
          "One person at Okuri builds each amplifier from start to finish, solders every joint, tests it for two " +
          "days and signs the base plate.",
      },
      {
        question: "Is there a headphone output?",
        answer: "No. For headphones, the Okuri A-1 and the Sotto Link both have one.",
      },
    ],
    tags: ["amplifier", "valve amplifier", "tube", "phono stage", "hand-built", "hi-fi"],
    seoTitle: "Okuri Hikari valve amplifier",
    seoDescription:
      "Hand-built valve amplifier with 2 × 25 W from four EL34 valves, automatic bias and a moving-magnet " +
      "phono input. In Champagne or Black.",
    colorways: [
      {
        key: "champagne",
        bodyFinish: "brushed-metal",
        accent: ["#2a211c", "satin"],
        soft: ["#1a1513", "leather"],
        detail: "#e8a04a",
      },
      {
        key: "black",
        bodyFinish: "satin",
        accent: ["#c8b48a", "brushed-metal"],
        soft: ["#1a1513", "leather"],
        detail: "#e8a04a",
      },
    ],
    model: { family: "amplifier", params: { style: "tube", knobs: 1 } },
    stockExceptions: [{ colorKey: "champagne", quantity: 2 }],
  },
  {
    slug: "sotto-link",
    name: "Sotto Link",
    brand: "sotto",
    category: "hi-fi",
    skuCode: "LINK",
    tagline: "Desktop DAC and headphone amplifier with a balanced output and one large volume dial.",
    description: [
      "The Sotto Link sits between a computer and a pair of headphones. It takes digital audio over USB-C, " +
        "optical or Bluetooth, converts it with a dual-mono DAC and drives the headphones from a class A " +
        "amplifier stage.",
      "There are two headphone outputs on the front: 6.35 mm and 4.4 mm balanced. The balanced output delivers " +
        "280 mW into 300 Ω, enough for the Okuri Kumo, and a low gain setting keeps sensitive earphones quiet " +
        "at the bottom of the dial. The dial is a 45 mm aluminium knob over a stepped attenuator.",
      "At the back, a line output feeds active speakers such as the Nordhavn M1 or B2, so the Link becomes " +
        "the volume control for the whole desk. It runs on power from the computer's USB-C port, and a second " +
        "port takes a phone charger when you need the full output.",
    ],
    priceCents: 27_900,
    publishedDaysAgo: 44,
    demand: 5,
    materials: "Machined aluminium case, aluminium volume dial, rubber feet",
    dimensions: "140 × 45 × 150 mm",
    weightGrams: 640,
    specs: [
      { group: "Sound", label: "DAC", value: "Dual mono, up to 32-bit/384 kHz and DSD256" },
      { group: "Sound", label: "Output power", value: "1.5 W into 32 Ω, 280 mW into 300 Ω (balanced)" },
      { group: "Sound", label: "Output impedance", value: "Under 0.5 Ω" },
      { group: "Sound", label: "Gain", value: "Low and high" },
      { group: "Connectivity", label: "Inputs", value: "USB-C, optical, Bluetooth 5.3 (AAC, aptX Adaptive, LDAC)" },
      { group: "Connectivity", label: "Headphone outputs", value: "6.35 mm, 4.4 mm balanced" },
      { group: "Connectivity", label: "Line output", value: "RCA, fixed or variable" },
      { group: "Build", label: "Power", value: "USB-C from the computer, or a second USB-C port for a charger" },
      { group: "Build", label: "Volume", value: "Stepped attenuator, 45 mm aluminium dial" },
      { group: "In the box", label: "Included", value: "USB-C cable, USB-A adapter" },
    ],
    highlights: [
      "6.35 mm and 4.4 mm balanced headphone outputs",
      "280 mW into 300 Ω: drives the Okuri Kumo",
      "USB-C, optical and Bluetooth with LDAC",
      "Line output for active speakers",
      "One 45 mm aluminium volume dial",
    ],
    faqs: [
      {
        question: "Do I need the second power port?",
        answer:
          "Not for most headphones: power from a computer drives anything up to about 100 Ω. For high-impedance " +
          "headphones on the balanced output, plug a phone charger into the second port.",
      },
      {
        question: "Does it work with a phone?",
        answer:
          "Yes, over USB-C with Android phones and recent iPhones, or over Bluetooth. Some phones limit the power " +
          "they supply; the charger port solves that.",
      },
      {
        question: "Can it drive speakers?",
        answer:
          "Not passive speakers. Its line output feeds active speakers or an amplifier, and with the output set " +
          "to variable the dial sets their volume.",
      },
      {
        question: "What is the balanced output for?",
        answer:
          "Headphones with a 4.4 mm balanced cable, such as the Okuri Kumo. It gives about four times the power " +
          "of the 6.35 mm output and keeps the two channels better separated.",
      },
      {
        question: "Is there a microphone input?",
        answer: "No. The Link is for listening only.",
      },
    ],
    tags: ["dac", "headphone amplifier", "desktop", "usb-c", "balanced"],
    seoTitle: "Sotto Link desktop DAC and headphone amplifier",
    seoDescription:
      "Desktop DAC and headphone amplifier with 6.35 mm and 4.4 mm balanced outputs, 280 mW into 300 Ω and a " +
      "line output for speakers. In Graphite or Stone.",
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
    ],
    model: { family: "amplifier", params: { style: "dac", knobs: 1 } },
  },
];
