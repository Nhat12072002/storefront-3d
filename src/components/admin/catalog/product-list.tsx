import { Plus } from "lucide-react";

import {
  AdminListSkeleton,
  DataTable,
  EmptyState,
  FilterBar,
  formatCount,
  ListFooter,
  type AdminListResult,
  type DataTableColumn,
  type FilterOption,
  type FilterSearch,
  type FilterSelect,
} from "@/components/admin/kit";
import { formatOrderDate } from "@/components/orders";
import { CutoutImage } from "@/components/product/cutout-image";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";
import { PRODUCT_LIST, PRODUCT_STOCK_LEVELS, type ProductListQuery } from "@/lib/validation/admin/catalog";
import type { AdminProductRow, AdminStockLevel, ProductListFilterOptions } from "@/server/admin";

import { ProductStatusBadge } from "./badges";
import { formatPriceRange, PRODUCT_NOUN, PRODUCT_STATUS_LABELS, STOCK_LEVEL_LABELS } from "./labels";

/** The row's cut-out tile, in CSS pixels (size-10). */
const THUMB_SIZES = "40px";

const SEARCH: FilterSearch = { label: "Search products", placeholder: "Name, slug or SKU" };

const STATUS_OPTIONS: FilterOption[] = Object.entries(PRODUCT_STATUS_LABELS).map(([value, label]) => ({ value, label }));
const STOCK_OPTIONS: FilterOption[] = PRODUCT_STOCK_LEVELS.map((level) => ({ value: level, label: STOCK_LEVEL_LABELS[level] }));

type ProductFilterName = (typeof PRODUCT_LIST.filterNames)[number];

function filterSelects(options: ProductListFilterOptions): ReadonlyArray<FilterSelect<ProductFilterName>> {
  return [
    { name: "status", label: "Status", allLabel: "All statuses", options: STATUS_OPTIONS },
    { name: "category", label: "Category", allLabel: "All categories", options: options.categories },
    { name: "brand", label: "Brand", allLabel: "All brands", options: options.brands },
    { name: "stock", label: "Stock", allLabel: "Any stock", options: STOCK_OPTIONS },
  ];
}

/** The level's word under the figure, in the tone its StockLevelBadge uses. */
const STOCK_TEXT_CLASSES: Readonly<Record<AdminStockLevel, string>> = {
  in: "text-success",
  low: "text-warning",
  out: "text-error",
};

/** Units that can be sold now; under it, the level when it asks for attention. */
function StockCell({ row }: { row: AdminProductRow }) {
  return (
    <span className="inline-flex flex-col items-end">
      <span>{formatCount(row.stock)}</span>
      {row.stockLevel === "in" ? null : (
        <span className={cn("font-sans text-caption", STOCK_TEXT_CLASSES[row.stockLevel])}>
          {STOCK_LEVEL_LABELS[row.stockLevel]}
        </span>
      )}
    </span>
  );
}

/**
 * Phones keep the product, its price, its stock and its status; the frame scrolls for the rest.
 * The cut-out sits on a surface tile, the store's ground for product pictures.
 */
const COLUMNS: ReadonlyArray<DataTableColumn<AdminProductRow>> = [
  {
    key: "product",
    header: "Product",
    sortKey: "name",
    isRowHeader: true,
    cell: (row) => (
      <span className="inline-flex items-center gap-3">
        <span className="relative size-10 shrink-0 overflow-hidden rounded-xs bg-surface">
          {row.thumbnailUrl ? <CutoutImage src={row.thumbnailUrl} alt="" sizes={THUMB_SIZES} className="p-[8%]" /> : null}
        </span>
        <span className="flex max-w-72 flex-col">
          <span className="truncate">{row.name}</span>
          <span className="truncate type-figure text-caption font-normal text-fg-muted">{row.slug}</span>
        </span>
      </span>
    ),
  },
  {
    key: "category",
    header: "Category",
    hideBelow: "md",
    cell: (row) => (
      <span className="flex flex-col">
        <span>{row.categoryName}</span>
        <span className="text-caption text-fg-muted">{row.brandName}</span>
      </span>
    ),
  },
  {
    key: "price",
    header: "Price",
    sortKey: "price",
    isNumeric: true,
    cell: (row) => (row.variantCount === 0 ? "—" : formatPriceRange(row.minPrice, row.maxPrice)),
  },
  { key: "stock", header: "Stock", sortKey: "stock", isNumeric: true, cell: (row) => <StockCell row={row} /> },
  { key: "status", header: "Status", cell: (row) => <ProductStatusBadge status={row.status} /> },
  {
    key: "updated",
    header: "Updated",
    sortKey: "updated",
    hideBelow: "md",
    cell: (row) => <time dateTime={row.updatedAt}>{formatOrderDate(row.updatedAt)}</time>,
  },
];

/** Why the list is empty, and the way forward: the first product (for a role that may create one), or every product again. */
function ProductListEmpty({ query, canCreate }: { query: ProductListQuery; canCreate: boolean }) {
  if (!PRODUCT_LIST.isFiltered(query)) {
    if (!canCreate) return <EmptyState title="No products yet" description="The catalogue has no product in any status yet." />;
    return (
      <EmptyState
        title="No products yet"
        description="A product starts as a draft: name it, give it a colour and a 3D shape, then write its page and publish it."
        action={
          <ButtonLink href={routes.adminProductNew()} size="sm" isMagnetic={false}>
            New product
          </ButtonLink>
        }
      />
    );
  }
  const hasFilters = PRODUCT_LIST.filterNames.some((name) => query.filters[name] !== undefined);
  const title = query.q
    ? `No products match “${query.q}”${hasFilters ? " with these filters" : ""}`
    : "No products match these filters";
  const description = query.q
    ? "The search looks at product names, slugs and the SKUs of their variants. Check the spelling, try part of it, or remove a filter."
    : "Remove a filter above to widen the list.";
  return (
    <EmptyState
      label="No match"
      title={title}
      description={description}
      action={
        <TextLink href={PRODUCT_LIST.resetHref(query)} variant="standalone">
          Show every product
        </TextLink>
      }
    />
  );
}

export interface ProductListViewProps {
  query: ProductListQuery;
  result: AdminListResult<AdminProductRow>;
  filterOptions: ProductListFilterOptions;
  /** The role may create products (products.create): the empty list offers the first one. */
  canCreate: boolean;
}

/** The product list under the page header: the filter bar, the table and its pages. */
export function ProductListView({ query, result, filterOptions, canCreate }: ProductListViewProps) {
  return (
    <>
      <FilterBar
        list={PRODUCT_LIST}
        query={query}
        label="Filter products"
        search={SEARCH}
        selects={filterSelects(filterOptions)}
        total={result.total}
        noun={PRODUCT_NOUN}
      />
      <DataTable
        caption="Products"
        columns={COLUMNS}
        rows={result.items}
        rowKey={(row) => row.id}
        rowHref={(row) => routes.adminProduct(row.id)}
        sort={PRODUCT_LIST.tableSort(query)}
        empty={<ProductListEmpty query={query} canCreate={canCreate} />}
      />
      <ListFooter list={PRODUCT_LIST} query={query} result={result} noun={PRODUCT_NOUN} />
    </>
  );
}

const FILTER_SELECT_COUNT = 4;

/** The list's shape while it streams in. */
export function ProductListSkeleton() {
  return <AdminListSkeleton columns={COLUMNS} label="Loading products" selects={FILTER_SELECT_COUNT} />;
}

/** The page header's action: products start here. Render it only for a role that may create them. */
export function NewProductLink() {
  return (
    <ButtonLink
      href={routes.adminProductNew()}
      size="sm"
      isMagnetic={false}
      iconStart={<Plus {...ICON_PROPS} className="size-4" />}
    >
      New product
    </ButtonLink>
  );
}
