import { hasLiveView } from "@/components/three/viewer/viewer-support";
import { SHOWCASE } from "@/config/showcase";
import { productImagePath } from "@/lib/product-images";
import { publicFileExists } from "@/lib/public-files";
import { TURN_STILL_THETAS, turnStillPath } from "@/lib/showcase-stills";
import { getProductBySlug } from "@/server/catalog";
import type { ProductDetailDTO } from "@/types/catalog";

import { loadSection } from "../home-data";
import { TURN_CHAPTERS, TURN_HEADING_ID } from "./turn-config";
import { TurnStage } from "./turn-stage";
import type { TurnChapter, TurnFinish, TurnStill } from "./turn-types";

interface OneTurnSectionProps {
  /** Position of the section on the home page, for its numbered label. */
  index: number;
}

/** Chapters with the spec sheet's own words; a label the product does not list drops its row. */
function toChapters(product: ProductDetailDTO): TurnChapter[] {
  return TURN_CHAPTERS.map(({ key, label, headline, specLabels, side }) => ({
    key,
    label,
    headline,
    side,
    facts: specLabels
      .map((specLabel) => product.specs.find((spec) => spec.label === specLabel))
      .filter((spec) => spec !== undefined)
      .map((spec) => ({ label: spec.label, value: spec.value })),
  }));
}

/** One finish per colour, priced and stocked from the variant Add to cart would add. */
function toFinishes(product: ProductDetailDTO): TurnFinish[] {
  return product.colors.flatMap((color) => {
    const variant = product.variants.find((candidate) => candidate.id === color.variantId);
    if (!variant) return [];
    const heroSrc = productImagePath(product.slug, color.colorKey, "hero");
    return [
      {
        key: color.colorKey,
        name: color.colorName,
        hex: color.colorHex,
        variantId: color.variantId,
        isAvailable: color.isAvailable,
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        stockStatus: variant.stock.status,
        stockAvailable: variant.stock.available,
        heroSrc: publicFileExists(heroSrc) ? heroSrc : null,
      },
    ];
  });
}

/** The turn's stills that are rendered, in the showcase colour; θ 0 is the hero cut-out. */
function toStills(product: ProductDetailDTO, colorKey: string, colorName: string, chapters: TurnChapter[]): TurnStill[] {
  return TURN_STILL_THETAS.flatMap((theta, position) => {
    const src = turnStillPath(product.slug, colorKey, theta);
    if (!publicFileExists(src)) return [];
    const side = chapters[position]?.side ?? "front";
    return [{ theta, src, alt: `${product.name} in ${colorName}, ${side} view` }];
  });
}

/**
 * One turn: the Okuri TT-1 turned once round by scrolling, pinned on a blueprint band, in five
 * chapters quoted from its spec sheet, with its buy panel in the frame (src/config/showcase.ts).
 * The product read is cached and tagged like its neighbours', so the section is part of the
 * prerendered shell; the client island gets plain values only. Renders nothing without the
 * product, and its resting layout when neither a live model nor a still can be shown.
 */
export async function OneTurnSection({ index }: OneTurnSectionProps) {
  const product = await loadSection("one turn", () => getProductBySlug(SHOWCASE.turn.slug), null);
  if (!product) return null;
  const finishes = toFinishes(product);
  if (finishes.length === 0) return null;

  const chapters = toChapters(product);
  const stillsColor = product.colors.find((color) => color.colorKey === SHOWCASE.turn.colorKey) ?? product.colors[0];
  const stills = stillsColor ? toStills(product, stillsColor.colorKey, stillsColor.colorName, chapters) : [];
  const initialFinish = finishes.some((finish) => finish.key === SHOWCASE.turn.colorKey)
    ? SHOWCASE.turn.colorKey
    : (finishes[0]?.key ?? SHOWCASE.turn.colorKey);

  return (
    <TurnStage
      index={index}
      headingId={TURN_HEADING_ID}
      product={{ slug: product.slug, name: product.name, dimensions: product.dimensions }}
      model={hasLiveView(product.model3d) ? product.model3d : null}
      finishes={finishes}
      initialFinish={initialFinish}
      stillsColor={{ key: stillsColor?.colorKey ?? SHOWCASE.turn.colorKey, name: stillsColor?.colorName ?? "" }}
      stills={stills}
      chapters={chapters}
    />
  );
}
