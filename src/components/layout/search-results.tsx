"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { brandHref } from "@/config/navigation";
import { routes } from "@/config/routes";
import { POPULAR_SEARCHES } from "@/domain/catalog/search";
import type { SearchSuggestionsDTO } from "@/types/catalog";

import { MenuProductTile, PanelLabel } from "./menu-parts";
import { toNavProduct } from "./nav-product";
import type { NavProduct } from "./navigation-types";
import type { SuggestionStatus } from "./use-search-suggestions";

const MAX_PRODUCTS = 6;
const TILE_SIZES = "(min-width: 1024px) 14rem, 45vw";

interface SearchResultsProps {
  query: string;
  status: SuggestionStatus;
  suggestions: SearchSuggestionsDTO | null;
  popularProducts: NavProduct[];
  onClose: () => void;
}

interface LinkItem {
  label: string;
  href: string;
}

function LinkColumn({ title, items, onClose }: { title: string; items: LinkItem[]; onClose: () => void }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <PanelLabel>{title}</PanelLabel>
      <ul className="flex flex-col">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onClose}
              className="flex min-h-11 items-center text-title-sm font-light transition-colors duration-base hover:text-accent"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ProductGridProps {
  title: string;
  products: NavProduct[];
  onClose: () => void;
  footer?: ReactNode;
}

function ProductGrid({ title, products, onClose, footer }: ProductGridProps) {
  const columns = products.length === 4 ? "md:grid-cols-4" : "md:grid-cols-3";
  return (
    <div className="flex flex-col gap-5">
      <PanelLabel>{title}</PanelLabel>
      <ul className={`grid grid-cols-2 gap-x-gutter gap-y-8 ${columns}`}>
        {products.map((product) => (
          <li key={product.id}>
            <MenuProductTile product={product} sizes={TILE_SIZES} isDeferred={false} onNavigate={onClose} />
          </li>
        ))}
      </ul>
      {footer}
    </div>
  );
}

function Layout({ aside, main }: { aside: ReactNode; main: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-x-gutter">
      <div className="flex flex-col gap-10 lg:col-span-4">{aside}</div>
      <div className="lg:col-span-7 lg:col-start-6">{main}</div>
    </div>
  );
}

const popularItems: LinkItem[] = POPULAR_SEARCHES.map((term) => ({ label: term, href: routes.search(term) }));

/** What the overlay shows under the input: popular picks, live suggestions, or an honest empty state. */
export function SearchResults({ query, status, suggestions, popularProducts, onClose }: SearchResultsProps) {
  if (status === "idle" || (status === "loading" && !suggestions)) {
    return (
      <div aria-busy={status === "loading"} className={status === "loading" ? "opacity-50 transition-opacity" : undefined}>
        <Layout
          aside={<LinkColumn title="Popular searches" items={popularItems} onClose={onClose} />}
          main={<ProductGrid title="Best sellers" products={popularProducts.slice(0, MAX_PRODUCTS)} onClose={onClose} />}
        />
      </div>
    );
  }

  if (status === "error" || !suggestions) {
    return <p className="text-lead text-fg-muted">Suggestions are unavailable right now. Press Enter to search for “{query}”.</p>;
  }

  const products = suggestions.products.slice(0, MAX_PRODUCTS).map(toNavProduct);
  const terms = suggestions.terms.map((term) => ({ label: term, href: routes.search(term) }));
  const categories = suggestions.categories.map((category) => ({ label: category.name, href: routes.category(category.slug) }));
  const brands = suggestions.brands.map((brand) => ({ label: brand.name, href: brandHref(brand.slug) }));
  const isEmpty = products.length + terms.length + categories.length + brands.length === 0;

  if (isEmpty) {
    return (
      <Layout
        aside={
          <div className="flex flex-col gap-10">
            <p className="text-title font-light">Nothing matches “{query}”.</p>
            <LinkColumn title="Try instead" items={popularItems} onClose={onClose} />
          </div>
        }
        main={<ProductGrid title="Best sellers" products={popularProducts.slice(0, MAX_PRODUCTS)} onClose={onClose} />}
      />
    );
  }

  return (
    <Layout
      aside={
        <>
          <LinkColumn title="Suggestions" items={terms} onClose={onClose} />
          <LinkColumn title="Categories" items={categories} onClose={onClose} />
          <LinkColumn title="Makers" items={brands} onClose={onClose} />
        </>
      }
      main={
        <ProductGrid
          title="Products"
          products={products}
          onClose={onClose}
          footer={
            <Link
              href={routes.search(query)}
              onClick={onClose}
              className="group/all inline-flex min-h-11 items-center gap-2 self-start text-small font-medium text-accent"
            >
              All results for “{query}”
              <ArrowRight {...ICON_PROPS} className="size-4 transition-transform duration-base group-hover/all:translate-x-0.5" />
            </Link>
          }
        />
      }
    />
  );
}
