import type { Money } from "@/lib/money";
import type { ModelDescriptor } from "@/lib/three/model-descriptor";
import type { StockStatus } from "@/types/catalog";

/**
 * What the server section hands One turn's client island: plain, serialisable values only, so the
 * section is part of the prerendered shell like its neighbours.
 */

export interface TurnFact {
  label: string;
  value: string;
}

export interface TurnChapter {
  key: string;
  label: string;
  headline: string;
  /** Rows quoted from the spec sheet; a label the product lacks is left out. */
  facts: TurnFact[];
  /** Which side faces the camera at the stop ("right side"), for the stage's text alternative. */
  side: string;
}

export interface TurnFinish {
  key: string;
  name: string;
  hex: string;
  /** The first purchasable variant of this colour (ProductColorOption.variantId). */
  variantId: string;
  isAvailable: boolean;
  price: Money;
  compareAtPrice: Money | null;
  stockStatus: StockStatus;
  /** Units that can be bought now, for a low-stock label. */
  stockAvailable: number;
  /** The colour's hero cut-out for the buy panel's thumbnail, or null before it is rendered. */
  heroSrc: string | null;
}

export interface TurnStill {
  /** Degrees from the hero heading: 0, 90, 180 or 270. */
  theta: number;
  src: string;
  alt: string;
}

export interface TurnProduct {
  slug: string;
  name: string;
  dimensions: string;
}

export interface TurnStageProps {
  /** Position of the section on the home page, for its numbered label. */
  index: number;
  headingId: string;
  product: TurnProduct;
  /** The live model; null keeps the stills (flipbook). */
  model: ModelDescriptor | null;
  finishes: TurnFinish[];
  initialFinish: string;
  /** Colour the stills are rendered in (the showcase colour). */
  stillsColor: { key: string; name: string };
  /** The turn stills that exist, by rising θ; θ 0 is the hero cut-out. */
  stills: TurnStill[];
  /** One per stop (TURN_STOPS), in order. */
  chapters: TurnChapter[];
}
