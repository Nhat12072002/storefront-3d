/**
 * Search text rules: how a query is normalised and tokenised, how matches are ranked and how
 * query completions are built. The match itself ("searchText contains every token") runs in the database.
 */

export const SEARCH_QUERY_MAX_LENGTH = 80;

/** Words beyond this are ignored: every token costs one LIKE condition in the database. */
export const SEARCH_MAX_TOKENS = 6;

/** Curated terms for the empty search overlay. Each one returns results in the planned catalog. */
export const POPULAR_SEARCHES = [
  "headphones",
  "earbuds",
  "speakers",
  "walnut",
  "sotto one",
  "stand",
] as const;

/** Rank tiers, best first. */
export const SEARCH_RANK = {
  /** The product name starts with the query. */
  namePrefix: 0,
  /** Every query word starts a word of the product name. */
  nameWords: 1,
  /** Matched through brand, category, tags or colours only. */
  other: 2,
} as const;

/** Unicode combining diacritical marks (U+0300 to U+036F), left over after NFKD decomposition. */
const COMBINING_MARKS = /[\u0300-\u036f]/g;
/**
 * Control characters (C0, DEL and C1). They separate words like spaces do. PostgreSQL refuses U+0000
 * in a text value, so a NUL kept in a query ("?q=%00") failed the whole product query.
 */
const CONTROL_CHARACTERS = /\p{Cc}/gu;
const WHITESPACE_RUN = /\s+/g;
/**
 * Characters that end a token. The list includes the LIKE wildcards (% and _), so a token can never
 * widen the database match. Hyphens and dots stay inside tokens ("tt-1", "6.5").
 */
const TOKEN_SEPARATORS = /[\s%_\\'"`~!@#$^&*()+=[\]{}|;:,<>/?]+/;
const EDGE_PUNCTUATION = /^[.-]+|[.-]+$/g;
const WORD_SEPARATORS = /[\s%_\\'"`~!@#$^&*()+=[\]{}|;:,<>/?.-]+/;
const SORT_LOCALE = "en";

/**
 * Lowercase, strip diacritics, turn control characters into spaces and collapse whitespace.
 * `Product.searchText` is stored in this form.
 */
export function normalizeSearchText(input: string): string {
  return input
    .normalize("NFKD")
    .replace(COMBINING_MARKS, "")
    .replace(CONTROL_CHARACTERS, " ")
    .toLowerCase()
    .replace(WHITESPACE_RUN, " ")
    .trim();
}

/** Canonical form of a query: equal searches produce the same string, and so the same cache key. */
export function normalizeSearchQuery(input: string): string {
  return normalizeSearchText(input).slice(0, SEARCH_QUERY_MAX_LENGTH).trim();
}

/** Distinct tokens of a query, in typing order. A product matches when its searchText contains all of them. */
export function tokenizeSearchQuery(input: string): string[] {
  const tokens = normalizeSearchQuery(input)
    .split(TOKEN_SEPARATORS)
    .map((token) => token.replace(EDGE_PUNCTUATION, ""))
    .filter((token) => token.length > 0);
  return [...new Set(tokens)].slice(0, SEARCH_MAX_TOKENS);
}

function splitWords(text: string): string[] {
  return normalizeSearchText(text)
    .split(WORD_SEPARATORS)
    .filter((word) => word.length > 0);
}

/** True when every word of the query starts some word of the text ("so on" matches "Sotto One"). */
export function matchesWordPrefixes(text: string, query: string): boolean {
  const words = splitWords(text);
  const queryWords = splitWords(query);
  return queryWords.length > 0 && queryWords.every((queryWord) => words.some((word) => word.startsWith(queryWord)));
}

/**
 * True when at least one word of the query starts a word of the text. Used for short names such as a
 * brand or a category, which a longer query only partly spells out ("calder spea" names Calder and Speakers).
 */
export function matchesAnyWordPrefix(text: string, query: string): boolean {
  const words = splitWords(text);
  return splitWords(query).some((queryWord) => words.some((word) => word.startsWith(queryWord)));
}

export function getSearchRank(name: string, query: string): number {
  const normalizedQuery = normalizeSearchQuery(query);
  if (normalizedQuery.length > 0 && normalizeSearchText(name).startsWith(normalizedQuery)) {
    return SEARCH_RANK.namePrefix;
  }
  return matchesWordPrefixes(name, normalizedQuery) ? SEARCH_RANK.nameWords : SEARCH_RANK.other;
}

export interface SearchRankable {
  name: string;
  salesCount: number;
}

/** Relevance order: name matches first, then units sold, then name so the order is stable. */
export function rankSearchResults<T extends SearchRankable>(items: readonly T[], query: string): T[] {
  return items
    .map((item) => ({ item, rank: getSearchRank(item.name, query) }))
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        b.item.salesCount - a.item.salesCount ||
        a.item.name.localeCompare(b.item.name, SORT_LOCALE),
    )
    .map((entry) => entry.item);
}

export interface SearchTextParts {
  name: string;
  brandName: string;
  categoryName: string;
  tags: readonly string[];
  colorNames: readonly string[];
}

/** Value for `Product.searchText`. Call it whenever a product, its brand, category, tags or colours change. */
export function buildProductSearchText(parts: SearchTextParts): string {
  const values = [parts.name, parts.brandName, parts.categoryName, ...parts.tags, ...parts.colorNames];
  return [...new Set(values.map(normalizeSearchText).filter((value) => value.length > 0))].join(" ");
}

/** What one matching product contributes to the completion vocabulary. */
export interface CompletionSource extends SearchTextParts {
  salesCount: number;
}

/**
 * Query completions: phrases from the matching products (names, brands, categories, tags, colours)
 * that extend the query. Phrases starting with the query come first, then the ones carried by the
 * products that sell most.
 */
export function buildTermCompletions(query: string, sources: readonly CompletionSource[], limit: number): string[] {
  const normalizedQuery = normalizeSearchQuery(query);
  if (normalizedQuery.length === 0) return [];

  const weights = new Map<string, number>();
  for (const source of sources) {
    const phrases = [source.name, source.brandName, source.categoryName, ...source.tags, ...source.colorNames];
    for (const term of new Set(phrases.map(normalizeSearchText))) {
      // One point per product keeps phrases ordered by frequency while nothing has sold yet.
      weights.set(term, (weights.get(term) ?? 0) + source.salesCount + 1);
    }
  }

  return [...weights.entries()]
    .filter(([term]) => term.length > 0 && term !== normalizedQuery && matchesWordPrefixes(term, normalizedQuery))
    .map(([term, weight]) => ({ term, weight, startsWithQuery: term.startsWith(normalizedQuery) }))
    .sort(
      (a, b) =>
        Number(b.startsWithQuery) - Number(a.startsWithQuery) ||
        b.weight - a.weight ||
        a.term.localeCompare(b.term, SORT_LOCALE),
    )
    .slice(0, limit)
    .map((candidate) => candidate.term);
}
