"use client";

import { useEffect, useState } from "react";

import { routes } from "@/config/routes";
import type { SearchSuggestionsDTO } from "@/types/catalog";

/** Wait for a pause in typing before asking the server. */
const DEBOUNCE_MS = 180;
/** One letter matches too much to be useful. */
export const MIN_QUERY_LENGTH = 2;

interface SuggestionResult {
  query: string;
  data: SearchSuggestionsDTO | null;
  isError: boolean;
}

export type SuggestionStatus = "idle" | "loading" | "ready" | "error";

/**
 * Live suggestions from /api/search/suggest for the search overlay. Results are keyed by the query
 * they answer, so a slow answer to an old query never replaces a newer one and nothing has to be
 * reset when the query is cleared.
 */
export function useSearchSuggestions(rawQuery: string) {
  const query = rawQuery.trim();
  const [result, setResult] = useState<SuggestionResult>({ query: "", data: null, isError: false });

  useEffect(() => {
    if (query.length < MIN_QUERY_LENGTH) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(routes.api.searchSuggest(query), { signal: controller.signal });
        if (!response.ok) throw new Error(`Search suggestions failed with ${response.status}`);
        const data = (await response.json()) as SearchSuggestionsDTO;
        setResult({ query, data, isError: false });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("search suggestions failed", { query, error });
        setResult({ query, data: null, isError: true });
      }
    }, DEBOUNCE_MS);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const isActive = query.length >= MIN_QUERY_LENGTH;
  const isAnswered = result.query === query;
  const status: SuggestionStatus = !isActive ? "idle" : !isAnswered ? "loading" : result.isError ? "error" : "ready";

  return { query, status, suggestions: isAnswered ? result.data : null };
}
