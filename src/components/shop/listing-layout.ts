/**
 * The editorial rhythm of a listing grid. Products are laid out in segments:
 *
 *  - "grid": ordinary cards, three across on desktop and two on phones;
 *  - "feature": one product drawn large (two rows tall on desktop) with two cards stacked beside it;
 *  - "picture": an editorial picture band between rows (a collection, never a product).
 *
 * Grid segments hold multiples of six where they can, because six cards fill whole rows at three
 * across and at two across. Pure function: the same products always give the same layout.
 */

export type ListingSegment<T> =
  | { kind: "grid"; key: string; items: Array<{ item: T; index: number }> }
  | {
      kind: "feature";
      key: string;
      side: "start" | "end";
      feature: { item: T; index: number };
      companions: Array<{ item: T; index: number }>;
    }
  | { kind: "picture"; key: string };

export interface ListingLayoutOptions {
  /** Insert one editorial picture band (first page only, long lists only). */
  hasPicture: boolean;
}

/** Below this many products the grid stays plain: a feature would dominate a short list. */
const FEATURE_MIN_ITEMS = 4;
/** From this many products the list opens with full rows before the first feature. */
const LONG_LIST_ITEMS = 9;
/** Cards that fill whole rows at both three and two across. */
const ROW_BLOCK = 6;
const FEATURE_BLOCK = 3;

type Indexed<T> = { item: T; index: number };

function gridSegment<T>(entries: Array<Indexed<T>>): ListingSegment<T> {
  return { kind: "grid", key: `grid-${entries[0]?.index ?? 0}`, items: entries };
}

function featureSegment<T>(entries: Array<Indexed<T>>, side: "start" | "end"): ListingSegment<T> | null {
  const [feature, ...companions] = entries;
  if (!feature) return null;
  return { kind: "feature", key: `feature-${feature.index}`, side, feature, companions };
}

/** Long lists: six cards, a feature, the picture, then rows and features alternating. */
function layoutLongList<T>(entries: Array<Indexed<T>>, options: ListingLayoutOptions): Array<ListingSegment<T>> {
  const segments: Array<ListingSegment<T>> = [];
  let cursor = 0;
  let featureSide: "start" | "end" = "end";
  let hasPlacedPicture = !options.hasPicture;

  while (cursor < entries.length) {
    const rows = entries.slice(cursor, cursor + ROW_BLOCK);
    segments.push(gridSegment(rows));
    cursor += rows.length;
    const block = entries.slice(cursor, cursor + FEATURE_BLOCK);
    if (block.length < FEATURE_BLOCK) {
      if (block.length > 0) segments.push(gridSegment(block));
      break;
    }
    const feature = featureSegment(block, featureSide);
    if (feature) segments.push(feature);
    cursor += block.length;
    featureSide = featureSide === "end" ? "start" : "end";
    if (!hasPlacedPicture) {
      segments.push({ kind: "picture", key: "picture" });
      hasPlacedPicture = true;
    }
  }
  return segments;
}

export function layoutListing<T>(items: readonly T[], options: ListingLayoutOptions): Array<ListingSegment<T>> {
  const entries = items.map((item, index) => ({ item, index }));
  if (entries.length < FEATURE_MIN_ITEMS) return entries.length > 0 ? [gridSegment(entries)] : [];
  if (entries.length >= LONG_LIST_ITEMS) return layoutLongList(entries, options);

  // Short lists open on the feature: a category of five reads as one object and its companions.
  const opening = featureSegment(entries.slice(0, FEATURE_BLOCK), "start");
  const rest = entries.slice(FEATURE_BLOCK);
  return [...(opening ? [opening] : []), ...(rest.length > 0 ? [gridSegment(rest)] : [])];
}
