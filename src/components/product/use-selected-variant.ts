"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

import type { ProductDetailDTO, VariantDTO } from "@/types/catalog";

import { getDefaultVariant, resolveVariantFromParams, variantSearch } from "./lib/variant-selection";

/** Fired after the page rewrites its own query string, so every reader of the URL updates. */
const VARIANT_CHANGE_EVENT = "sotto:variant-change";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  window.addEventListener(VARIANT_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(VARIANT_CHANGE_EVENT, onChange);
  };
}

const readSearch = () => window.location.search;
/** The prerendered page shows the default variant; the URL's choice applies once hydrated. */
const readServerSearch = () => "";

/**
 * The variant the URL names (`?color=` or `?variant=`), or the product's default. Choosing another
 * rewrites the query string in place (no navigation, no scroll), so a shared link opens on the same
 * colour. Reading `window.location` instead of `useSearchParams` keeps the product stage in the
 * prerendered HTML.
 */
export function useSelectedVariant(product: ProductDetailDTO): [VariantDTO, (variant: VariantDTO) => void] {
  const search = useSyncExternalStore(subscribe, readSearch, readServerSearch);
  const variant = useMemo(
    () => resolveVariantFromParams(product, new URLSearchParams(search)) ?? getDefaultVariant(product),
    [product, search],
  );

  const select = useCallback(
    (next: VariantDTO) => {
      const { pathname, hash } = window.location;
      const nextSearch = variantSearch(product, next, window.location.search);
      window.history.replaceState(window.history.state, "", `${pathname}${nextSearch}${hash}`);
      window.dispatchEvent(new Event(VARIANT_CHANGE_EVENT));
    },
    [product],
  );

  return [variant, select];
}
