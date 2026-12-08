import "server-only";

import { formatMoney } from "@/lib/money";
import { publicFileExists } from "@/lib/public-files";
import { padFigure } from "@/lib/utils";
import { listProducts } from "@/server/catalog";
import type { ProductListQuery } from "@/types/catalog";

import type { ListingFact } from "./listing-hero";

/** Best sellers looked at to find one with a render, for the hero's stand-in. */
const STAND_IN_CANDIDATES = 12;

export interface ListingSummary {
  total: number;
  /** The hero's spec table: products, makers, colourways and the price span of the listing. */
  facts: ListingFact[];
  /** The best-selling product's render, to stand in for a cover that is not rendered. */
  standIn: string | null;
}

/** The facts of a whole listing (no filter applied), from the same cached query as the listing. */
export async function summarizeListing(scope: Pick<ProductListQuery, "category" | "collection">): Promise<ListingSummary> {
  const { total, facets, items } = await listProducts({ ...scope, sort: "best-selling", pageSize: STAND_IN_CANDIDATES });
  const makers = facets.brands.filter((option) => option.count > 0).length;
  const colourways = facets.colors.filter((option) => option.count > 0).length;
  const { min, max } = facets.priceRange;
  const standIn = items.map((item) => item.image?.url).find((url) => url !== undefined && publicFileExists(url));

  return {
    total,
    standIn: standIn ?? null,
    facts: [
      { term: "Products", value: padFigure(total) },
      { term: "Makers", value: padFigure(makers) },
      { term: "Colourways", value: padFigure(colourways) },
      { term: "Price", value: min === max ? formatMoney(min) : `${formatMoney(min)} – ${formatMoney(max)}` },
    ],
  };
}

/** A listing title over one or two lines: "Turntables &" / "Hi-Fi", "Studio" / "Reference". */
export function titleLines(name: string): string[] {
  const ampersand = name.indexOf(" & ");
  if (ampersand > 0) return [name.slice(0, ampersand + 2), name.slice(ampersand + 3)];
  const words = name.split(" ");
  return words.length === 2 ? words : [name];
}
