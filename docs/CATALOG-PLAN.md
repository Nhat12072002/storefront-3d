# Catalog plan (binding)

SOTTO is a fictional retailer of premium audio from independent makers. Everything here is demo data.
This file fixes the **identifiers** that several workstreams share: the seed script, the procedural
3D models, the image renderer, editorial scenes and page copy. You may refine copy, specs and exact
prices, but **never change a slug, a colour key, a family or its params** without updating every
consumer (`grep` for the slug).

Brand names were checked against real audio companies on 2026-12-08 (see `docs/names.json`).

## Brands

| slug | name | origin | makes |
| --- | --- | --- | --- |
| `sotto` | Sotto | Copenhagen, Denmark | House line: headphones, earbuds, desktop audio |
| `nordhavn` | Nordhavn | Aarhus, Denmark | Loudspeakers and soundbars |
| `okuri` | Okuri | Kyoto, Japan | Turntables and amplifiers |
| `calder` | Calder | Portland, USA | Travel headphones and portable speakers |
| `halde` | Halde | Stuttgart, Germany | Stands, cases and everyday headphones |

## Categories (top level, in menu order)

| slug | name | contains |
| --- | --- | --- |
| `headphones` | Headphones | over-ear headphones |
| `earbuds` | Earbuds | true-wireless earbuds |
| `speakers` | Speakers | bookshelf, tower, portable, tabletop, soundbar |
| `hi-fi` | Turntables & Hi-Fi | turntables, amplifiers, DACs |
| `accessories` | Accessories | stands, cases |

## Collections

| slug | name | idea | products |
| --- | --- | --- | --- |
| `studio-reference` | Studio Reference | Neutral gear for mixing and critical listening | sotto-one-open, sotto-studio, nordhavn-m1, sotto-link, okuri-shizuku |
| `travel-light` | Travel Light | Wireless, compact, long battery | sotto-one, calder-drift, sotto-bud, calder-pip, calder-can, halde-case |
| `analog-evening` | Analog Evening | Records, valves and wood | okuri-tt1, okuri-ttd, okuri-hikari, okuri-a1, nordhavn-b2, okuri-kumo |
| `small-rooms` | Small Rooms | Big sound for desks and apartments | sotto-radio, nordhavn-line, nordhavn-b2, calder-lantern, sotto-link, sotto-bud-lite |

The first three are `isFeatured` (homepage "Featured collections").

## Colour keys

One key = one name + swatch everywhere (filters, variants, image file names, 3D colourways).

| key | name | swatch |
| --- | --- | --- |
| `graphite` | Graphite | `#2e2e30` |
| `stone` | Stone | `#cfcdc6` |
| `blueprint` | Blueprint | `#2456d6` |
| `sand` | Sand | `#c9b79c` |
| `black` | Black | `#141414` |
| `white` | White | `#f2f1ed` |
| `moss` | Moss | `#5d6b4f` |
| `clay` | Clay | `#b5654a` |
| `ink` | Ink | `#1f2a44` |
| `bone` | Bone | `#e6dfd1` |
| `rust` | Rust | `#9a4a2f` |
| `walnut` | Walnut | `#6b4a33` |
| `ebony` | Ebony | `#2a211c` |
| `silver` | Silver | `#b9bbbe` |
| `champagne` | Champagne | `#c8b48a` |
| `aluminium` | Aluminium | `#a9acb0` |

## Products (26)

`family {params}` refers to `src/lib/three/model-descriptor.ts`. Omitted params take the schema default.
The first colour listed is the default variant. Prices are USD list prices (store as cents).
Every product is `ACTIVE` unless noted. "sale" = set `compareAtPrice`.

### Headphones — category `headphones`, family `over-ear`

| slug | name | brand | params | colours | options | price | notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `sotto-one` | Sotto One | sotto | cupShape oval, band single, yoke fork, back closed | graphite, stone, blueprint, sand | finish: `Leather pads` / `Fabric pads` (same price) | 449 | Flagship wireless ANC. **Hero product**, featured, best seller. 8 variants. |
| `sotto-one-open` | Sotto One Open | sotto | cupShape oval, band single, yoke fork, back open, wired true | graphite, stone | — | 599 | Open-back wired reference. Featured. |
| `sotto-studio` | Sotto Studio | sotto | cupShape squircle, band split, yoke stem, wired true | black, stone | — | 329 | Closed studio monitor. |
| `calder-drift` | Calder Drift | calder | cupShape round, band single, yoke ring | moss, clay, ink | — | 249 (sale, was 299) | Compact travel wireless. |
| `okuri-kumo` | Okuri Kumo | okuri | cupShape round, band suspension, yoke ring, back open, wired true | walnut, ebony | — | 749 | Wooden cups (bodyFinish wood). Badge "Limited edition". Low stock (3 and 2 units). |
| `halde-atelier` | Halde Atelier | halde | cupShape round, band split, yoke stem | bone, black, rust | — | 189 | Everyday wireless. Recently published (new arrival). |

### Earbuds — category `earbuds`, family `earbuds`

| slug | name | brand | params | colours | options | price | notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `sotto-bud` | Sotto Bud | sotto | style stem, caseShape pebble | graphite, stone, blueprint | — | 229 | Flagship ANC buds. Featured, best seller, new arrival. |
| `sotto-bud-lite` | Sotto Bud Lite | sotto | style bean, caseShape square | stone, graphite, sand | — | 129 | Entry buds. |
| `calder-pip` | Calder Pip | calder | style sport-hook, caseShape pill | moss, clay, ink | — | 149 (sale, was 179) | Sport buds. |
| `okuri-shizuku` | Okuri Shizuku | okuri | style bean, caseShape pebble | silver, black | — | 349 | Metal-shell audiophile buds (bodyFinish polished-metal). |

### Speakers — category `speakers`

| slug | name | brand | family {params} | colours | options | price | notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `nordhavn-b2` | Nordhavn B2 | nordhavn | bookshelf-speaker {format bookshelf, drivers 2, pair true} | walnut, black, white | size: `5.25 in` (699) / `6.5 in` (899) | from 699 | Active bookshelf pair. Featured, best seller. |
| `nordhavn-t5` | Nordhavn T5 | nordhavn | bookshelf-speaker {format tower, drivers 3, pair true} | walnut, black | — | 1899 | Floorstanding pair. |
| `nordhavn-m1` | Nordhavn M1 | nordhavn | bookshelf-speaker {format monitor, drivers 2, pair false} | black, white | — | 399 | Single studio monitor. |
| `nordhavn-line` | Nordhavn Line | nordhavn | soundbar {fabric true} | stone, graphite | size: `Compact 80 cm` (549, length compact) / `Full 120 cm` (749, length full) | from 549 | Soundbar. 3D shows the `full` length. |
| `calder-can` | Calder Can | calder | portable-speaker {shape cylinder, strap true} | moss, clay, ink, stone | — | 179 | Portable. Best seller. |
| `calder-lantern` | Calder Lantern | calder | portable-speaker {shape lantern, strap true} | clay, ink | — | 249 | Portable with handle. New arrival. |
| `sotto-radio` | Sotto Radio | sotto | portable-speaker {shape brick, strap false} | stone, graphite, blueprint | — | 299 (sale, was 349) | Tabletop speaker. |

### Turntables & Hi-Fi — category `hi-fi`

| slug | name | brand | family {params} | colours | options | price | notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `okuri-tt1` | Okuri TT-1 | okuri | turntable {plinth slab, drive belt, dustCover false} | walnut, black, white | — | 899 | Belt-drive turntable. Featured. |
| `okuri-ttd` | Okuri TT-D | okuri | turntable {plinth rounded, drive direct, dustCover true} | silver, black | — | 1299 | Direct-drive turntable. |
| `okuri-a1` | Okuri A-1 | okuri | amplifier {style integrated, knobs 2, meters true} | silver, black | — | 1099 | Integrated amplifier. |
| `okuri-hikari` | Okuri Hikari | okuri | amplifier {style tube, knobs 1} | champagne, black | — | 1599 | Valve amplifier. Badge "Hand-built". Low stock. |
| `sotto-link` | Sotto Link | sotto | amplifier {style dac, knobs 1} | graphite, stone | — | 279 | Desktop DAC / headphone amp. New arrival. |

### Accessories — category `accessories`

| slug | name | brand | family {params} | colours | options | price | notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `halde-arc` | Halde Arc Stand | halde | headphone-stand {style arc} | walnut, black, aluminium | — | 89 | Bent-wood / metal arc stand. |
| `halde-post` | Halde Post Stand | halde | headphone-stand {style post} | black, stone | size: `24 cm` (69) / `30 cm` (79) | from 69 | Weighted post stand. |
| `halde-hook` | Halde Desk Hook | halde | headphone-stand {style hook} | black, aluminium | — | 29 | Under-desk hook. **Out of stock** in every colour (tests the sold-out state). |
| `halde-case` | Halde Hard Case | halde | carry-case {shape oval} | black, moss, clay | size: `Standard` (59) / `Large` (69) | from 59 | Travel case for over-ear headphones. |

## Stock scenarios the seed must cover

- Healthy stock (25–80 units) for most variants.
- Low stock (≤ lowStockThreshold): both `okuri-kumo` colours, `okuri-hikari` champagne, `sotto-one` sand + Fabric pads.
- Out of stock: every `halde-hook` variant, `calder-drift` clay, `nordhavn-b2` white 6.5 in.
- One backorder example: `okuri-ttd` silver (`allowBackorder: true`, quantity 0).

## Coupons the seed must create

| code | type | value | rules |
| --- | --- | --- | --- |
| `WELCOME10` | PERCENTAGE | 10 | no minimum, one per customer |
| `WINTER20` | PERCENTAGE | 20 | min subtotal $300, max discount $200, expires 2027-01-31 |
| `FIFTYOFF` | FIXED_AMOUNT | $50 | min subtotal $400 |
| `FREESHIP` | FREE_SHIPPING | — | no minimum |
| `EXPIRED15` | PERCENTAGE | 15 | expired 2026-06-30 (tests the expired path) |
| `MAXEDOUT` | PERCENTAGE | 25 | usageLimit 1, usageCount 1 (tests the exhausted path) |

## Shipping methods the seed must create

| code | name | price | free over | days | countries |
| --- | --- | --- | --- | --- | --- |
| `standard` | Standard | $8 | $150 | 3–6 | all |
| `express` | Express | $18 | — | 1–3 | all |
| `next-day` | Next day | $32 | — | 1–1 | US, DK, DE, NL, SE, GB |

`POLICIES.freeShippingThresholdCents` in `src/config/store.ts` mirrors the `standard` rule.

## Images

Product images are rendered from the 3D models (`npm run assets:render`) as square transparent
cut-outs at `public/images/products/<slug>/<colorKey>-<view>.webp` — always build the path with
`productImagePath()` from `src/lib/product-images.ts`, never by hand.
The seed creates `ProductImage` rows for: all four views of the default colour, then `hero` + `angle`
for every other colour. Each product also gets an opaque social card at `productSocialImagePath(slug)`.
Editorial pictures are listed in `src/config/editorial-images.ts`.
