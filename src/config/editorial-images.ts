/**
 * Editorial image manifest.
 *
 * Every non-product picture on the site (category tiles, collection covers, promos, story,
 * gallery, fallbacks for the 3D sections) is rendered from the procedural 3D models by
 * `npm run assets:render` into public/images/editorial/<id>.jpg. Pages reference pictures only
 * through this manifest, and the renderer builds one scene per entry, so the two never drift.
 *
 * `scene` is art direction for the renderer: which products appear (slug + colour key from
 * docs/CATALOG-PLAN.md), the ground colour, and what the frame should show.
 * Grounds: stone = page background (#dfdedb), surface = #d3d2ce, ink = #26251e, blueprint = #2456d6.
 *
 * Editorial pictures are opaque JPEGs. Every pixel on the border of the frame must be the flat
 * ground colour (shadows and props fade out before the edge), so a picture placed on a section
 * of the same ground shows no box.
 */
export type EditorialGround = "stone" | "surface" | "ink" | "blueprint";

export interface EditorialScene {
  ground: EditorialGround;
  products: ReadonlyArray<{ slug: string; colorKey: string }>;
  direction: string;
}

export interface EditorialImage {
  src: string;
  width: number;
  height: number;
  alt: string;
  scene: EditorialScene;
}

const PORTRAIT = { width: 1600, height: 2000 } as const; // 4:5
const LANDSCAPE = { width: 2400, height: 1600 } as const; // 3:2
const BANNER = { width: 2400, height: 1200 } as const; // 2:1
const SQUARE = { width: 1200, height: 1200 } as const;
const CINEMA = { width: 2400, height: 1350 } as const; // 16:9

function entry<TId extends string>(
  id: TId,
  size: { width: number; height: number },
  alt: string,
  scene: EditorialScene,
): EditorialImage & { id: TId } {
  return { id, src: `/images/editorial/${id}.jpg`, ...size, alt, scene };
}

export const EDITORIAL_IMAGES = {
  // ── Hero + fallbacks for the live 3D sections ──
  "hero-sotto-one": entry(
    "hero-sotto-one",
    { width: 2560, height: 1132 },
    "Sotto One headphones in Graphite, Stone, Blueprint and Sand",
    {
      ground: "stone",
      products: [
        { slug: "sotto-one", colorKey: "graphite" },
        { slug: "sotto-one", colorKey: "stone" },
        { slug: "sotto-one", colorKey: "blueprint" },
        { slug: "sotto-one", colorKey: "sand" },
      ],
      direction:
        "All four colourways in one formation that spans ~82% of the frame width: Graphite in front and largest, the others staggered beside and behind it, each turned a few degrees so the group reads as a set. Soft contact shadows, nothing else in frame. This is the resting composition of the live 3D hero; the still is its fallback when WebGL is unavailable.",
    },
  ),
  "hero-sotto-one-portrait": entry(
    "hero-sotto-one-portrait",
    { width: 1200, height: 1400 },
    "Sotto One headphones in Graphite",
    {
      ground: "stone",
      products: [{ slug: "sotto-one", colorKey: "graphite" }],
      direction: "Front view filling ~86% of the width, for phones.",
    },
  ),
  "story-step-1": entry("story-step-1", CINEMA, "Sotto One headphones, three-quarter view", {
    ground: "ink",
    products: [{ slug: "sotto-one", colorKey: "stone" }],
    direction: "Whole headphone, three-quarter view, rim light from the left. Explode amount 0.",
  }),
  "story-step-2": entry("story-step-2", CINEMA, "Sotto One ear cushion lifted away from the cup", {
    ground: "ink",
    products: [{ slug: "sotto-one", colorKey: "stone" }],
    direction: "Camera close on the left cup; cushion and baffle separated from the housing. Explode amount ~0.35.",
  }),
  "story-step-3": entry("story-step-3", CINEMA, "The 40 mm driver of the Sotto One, exposed", {
    ground: "ink",
    products: [{ slug: "sotto-one", colorKey: "stone" }],
    direction: "Driver and magnet assembly floating between baffle and housing, lit from above. Explode amount ~0.7.",
  }),
  "story-step-4": entry("story-step-4", CINEMA, "Every part of the Sotto One laid out in line", {
    ground: "ink",
    products: [{ slug: "sotto-one", colorKey: "stone" }],
    direction: "Full exploded view along the cup axis, all parts in a line. Explode amount 1.",
  }),

  // ── Category tiles ──
  "category-headphones": entry("category-headphones", PORTRAIT, "Sotto One Open headphones in Stone on a low plinth", {
    ground: "stone",
    products: [{ slug: "sotto-one-open", colorKey: "stone" }],
    direction: "Three-quarter view on a low round plinth, product tall in frame.",
  }),
  "category-earbuds": entry("category-earbuds", PORTRAIT, "Sotto Bud earbuds in Blueprint beside their open case", {
    ground: "stone",
    products: [{ slug: "sotto-bud", colorKey: "blueprint" }],
    direction: "Open case with one bud seated and one lying in front, close crop from slightly above.",
  }),
  "category-speakers": entry("category-speakers", PORTRAIT, "A pair of Nordhavn B2 speakers in Walnut", {
    ground: "stone",
    products: [{ slug: "nordhavn-b2", colorKey: "walnut" }],
    direction: "The pair staggered in depth, front baffles toward camera, low camera for presence.",
  }),
  "category-hi-fi": entry("category-hi-fi", PORTRAIT, "Okuri TT-1 turntable in Walnut with a record on the platter", {
    ground: "stone",
    products: [{ slug: "okuri-tt1", colorKey: "walnut" }],
    direction: "High three-quarter view so platter, record and tonearm read clearly.",
  }),
  "category-accessories": entry(
    "category-accessories",
    PORTRAIT,
    "Sotto Studio headphones resting on a Halde Arc Stand in Walnut",
    {
      ground: "stone",
      products: [
        { slug: "halde-arc", colorKey: "walnut" },
        { slug: "sotto-studio", colorKey: "black" },
      ],
      direction: "Headphones hanging on the stand, front view.",
    },
  ),

  // ── Collection covers ──
  "collection-studio-reference": entry(
    "collection-studio-reference",
    LANDSCAPE,
    "Sotto Studio headphones, a Nordhavn M1 monitor and the Sotto Link amp on a desk slab",
    {
      ground: "surface",
      products: [
        { slug: "sotto-studio", colorKey: "black" },
        { slug: "nordhavn-m1", colorKey: "black" },
        { slug: "sotto-link", colorKey: "graphite" },
      ],
      direction: "Desk-height still life on a thick slab: monitor at the back left, amp centre, headphones lying front right.",
    },
  ),
  "collection-travel-light": entry(
    "collection-travel-light",
    LANDSCAPE,
    "Calder Drift headphones, Calder Pip earbuds, a Calder Can speaker and a Halde case",
    {
      ground: "stone",
      products: [
        { slug: "calder-drift", colorKey: "moss" },
        { slug: "halde-case", colorKey: "moss" },
        { slug: "calder-pip", colorKey: "moss" },
        { slug: "calder-can", colorKey: "clay" },
      ],
      direction: "Top-down packing layout on the ground plane, even spacing, hard directional light with long shadows.",
    },
  ),
  "collection-analog-evening": entry(
    "collection-analog-evening",
    LANDSCAPE,
    "Okuri TT-1 turntable and Hikari valve amplifier between Nordhavn B2 speakers at dusk",
    {
      ground: "ink",
      products: [
        { slug: "okuri-tt1", colorKey: "walnut" },
        { slug: "okuri-hikari", colorKey: "champagne" },
        { slug: "nordhavn-b2", colorKey: "walnut" },
      ],
      direction: "Low warm key light, valves glowing, speakers flanking a long console block. Dark ground.",
    },
  ),
  "collection-small-rooms": entry(
    "collection-small-rooms",
    LANDSCAPE,
    "Sotto Radio in Blueprint, the Nordhavn Line soundbar and a Calder Lantern speaker",
    {
      ground: "stone",
      products: [
        { slug: "sotto-radio", colorKey: "blueprint" },
        { slug: "nordhavn-line", colorKey: "stone" },
        { slug: "calder-lantern", colorKey: "clay" },
      ],
      direction: "Stepped blocks like shelves; one product per step.",
    },
  ),

  // ── Promotional banners ──
  "promo-speakers-event": entry("promo-speakers-event", BANNER, "Nordhavn T5 tower speakers and B2 bookshelf speakers", {
    ground: "blueprint",
    products: [
      { slug: "nordhavn-t5", colorKey: "walnut" },
      { slug: "nordhavn-b2", colorKey: "black" },
    ],
    direction: "Products grouped on the right half; the left half stays empty blue for the headline.",
  }),
  "promo-new-arrival": entry("promo-new-arrival", BANNER, "Sotto Link desktop amplifier with Sotto One Open headphones", {
    ground: "ink",
    products: [
      { slug: "sotto-link", colorKey: "stone" },
      { slug: "sotto-one-open", colorKey: "graphite" },
    ],
    direction: "Products on the left half, lit from the right; the right half stays empty for the headline.",
  }),

  // ── Brand story ──
  "story-listening-room": entry(
    "story-listening-room",
    LANDSCAPE,
    "The listening room: Okuri TT-D turntable and A-1 amplifier between Nordhavn T5 speakers",
    {
      ground: "stone",
      products: [
        { slug: "okuri-ttd", colorKey: "silver" },
        { slug: "okuri-a1", colorKey: "silver" },
        { slug: "nordhavn-t5", colorKey: "walnut" },
      ],
      direction: "Symmetrical wide shot: towers left and right, turntable and amp on a low console between them.",
    },
  ),
  "story-materials": entry("story-materials", PORTRAIT, "Close view of the leather cushion and aluminium yoke of a Sotto One in Sand", {
    ground: "stone",
    products: [{ slug: "sotto-one", colorKey: "sand" }],
    direction: "Macro on one ear cup: cushion, yoke pivot and cup edge. Shallow, raking light to show texture.",
  }),
  "story-bench": entry("story-bench", PORTRAIT, "A Sotto One taken apart on the test bench", {
    ground: "surface",
    products: [{ slug: "sotto-one", colorKey: "graphite" }],
    direction: "Half-exploded headphone (explode ~0.5), three-quarter view from above.",
  }),

  // ── Gallery (square) ──
  "gallery-1": entry("gallery-1", SQUARE, "Sotto One headphones in Blueprint from above", {
    ground: "stone",
    products: [{ slug: "sotto-one", colorKey: "blueprint" }],
    direction: "Top-down, headphones lying flat, cups folded outward.",
  }),
  "gallery-2": entry("gallery-2", SQUARE, "Two Calder Can speakers in Stone and Clay", {
    ground: "blueprint",
    products: [
      { slug: "calder-can", colorKey: "stone" },
      { slug: "calder-can", colorKey: "clay" },
    ],
    direction: "One standing, one lying on its side, on the blue ground.",
  }),
  "gallery-3": entry("gallery-3", SQUARE, "Okuri TT-1 turntable in White from above", {
    ground: "stone",
    products: [{ slug: "okuri-tt1", colorKey: "white" }],
    direction: "Straight top-down, platter centred.",
  }),
  "gallery-4": entry("gallery-4", SQUARE, "Sotto Bud charging case in Stone", {
    ground: "ink",
    products: [{ slug: "sotto-bud", colorKey: "stone" }],
    direction: "Closed case, macro, single hard highlight.",
  }),
  "gallery-5": entry("gallery-5", SQUARE, "Halde Atelier headphones in Rust on a Halde Post Stand", {
    ground: "stone",
    products: [
      { slug: "halde-post", colorKey: "stone" },
      { slug: "halde-atelier", colorKey: "rust" },
    ],
    direction: "Side view, headphones hanging on the stand.",
  }),
  "gallery-6": entry("gallery-6", SQUARE, "Nordhavn M1 monitor in White", {
    ground: "surface",
    products: [{ slug: "nordhavn-m1", colorKey: "white" }],
    direction: "Front three-quarter, hard light from the upper left, crisp shadow.",
  }),
  "gallery-7": entry("gallery-7", SQUARE, "Okuri Hikari valve amplifier in Black with its valves lit", {
    ground: "ink",
    products: [{ slug: "okuri-hikari", colorKey: "black" }],
    direction: "Low front view, valve glow is the main light.",
  }),
  "gallery-8": entry("gallery-8", SQUARE, "Calder Lantern speaker and Calder Pip earbuds in Ink", {
    ground: "stone",
    products: [
      { slug: "calder-lantern", colorKey: "ink" },
      { slug: "calder-pip", colorKey: "ink" },
    ],
    direction: "Lantern standing, earbud case open at its foot.",
  }),

  // ── About ──
  "about-lineup": entry("about-lineup", LANDSCAPE, "Five products from the SOTTO range in a row", {
    ground: "stone",
    products: [
      { slug: "sotto-one", colorKey: "stone" },
      { slug: "nordhavn-m1", colorKey: "white" },
      { slug: "okuri-tt1", colorKey: "black" },
      { slug: "calder-can", colorKey: "moss" },
      { slug: "halde-arc", colorKey: "aluminium" },
    ],
    direction: "Evenly spaced line-up on one long low plinth, straight-on camera.",
  }),
  "about-desk": entry("about-desk", PORTRAIT, "Sotto One Open headphones on a Halde Arc Stand next to a Sotto Link amp", {
    ground: "surface",
    products: [
      { slug: "halde-arc", colorKey: "black" },
      { slug: "sotto-one-open", colorKey: "stone" },
      { slug: "sotto-link", colorKey: "graphite" },
    ],
    direction: "Desk still life, three-quarter view.",
  }),

  // ── Utility ──
  "empty-stand": entry("empty-stand", PORTRAIT, "An empty Halde Arc Stand", {
    ground: "stone",
    products: [{ slug: "halde-arc", colorKey: "walnut" }],
    direction: "The stand alone, nothing hanging on it. Used for 404 and empty cart/wishlist states.",
  }),
  "og-base": entry("og-base", { width: 1200, height: 630 }, "Sotto One headphones in Graphite", {
    ground: "stone",
    products: [{ slug: "sotto-one", colorKey: "graphite" }],
    direction: "Product on the right two thirds; left third empty for the wordmark added by opengraph-image.",
  }),
} as const;

export type EditorialImageId = keyof typeof EDITORIAL_IMAGES;

export function editorialImage(id: EditorialImageId): EditorialImage {
  return EDITORIAL_IMAGES[id];
}

export const GALLERY_IMAGE_IDS = [
  "gallery-1",
  "gallery-2",
  "gallery-3",
  "gallery-4",
  "gallery-5",
  "gallery-6",
  "gallery-7",
  "gallery-8",
] as const satisfies readonly EditorialImageId[];
