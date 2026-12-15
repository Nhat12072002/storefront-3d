import { deleteCategoryAction } from "@/actions/admin/catalog";
import {
  DataTable,
  DataTableSkeleton,
  EmptyState,
  formatCount,
  StatusBadge,
  type DataTableColumn,
} from "@/components/admin/kit";
import { formatOrderDate } from "@/components/orders";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { padFigure } from "@/lib/utils";
import { CATALOG_LIMITS, PRODUCT_LIST } from "@/lib/validation/admin/catalog";
import { categoryHoldMessage, type AdminCategoryRow, type AdminOption } from "@/server/admin";

import { CategoryRowActions } from "./category-actions";
import { parentChoices } from "./category-tree";
import { CATEGORY_NOUN } from "./labels";

/** Where the store shows the category: in its menu, under a parent, or nowhere until something sells. */
function StoreCell({ row }: { row: AdminCategoryRow }) {
  if (row.isInMenu) return <StatusBadge tone="positive">In the menu</StatusBadge>;
  if (row.parentId !== null) {
    return (
      <span className="flex flex-col items-start gap-1">
        <StatusBadge>Sub-category</StatusBadge>
        <span className="text-caption text-fg-muted">Listed under {row.parentName}</span>
      </span>
    );
  }
  return (
    <span className="flex flex-col items-start gap-1">
      <StatusBadge tone="warning">Not listed</StatusBadge>
      <span className="text-caption text-fg-muted">Nothing on sale in it yet</span>
    </span>
  );
}

/** A row with the parents its dialog offers: every category outside its own branch. */
interface CategoryRowModel extends AdminCategoryRow {
  parentOptions: AdminOption[];
}

/** Phones keep the order, the category, its products, where the store shows it and the actions. */
const BASE_COLUMNS: ReadonlyArray<DataTableColumn<CategoryRowModel>> = [
  { key: "position", header: "No.", cell: (row) => <span className="type-figure text-fg-muted">{padFigure(row.position)}</span> },
  {
    key: "category",
    header: "Category",
    isRowHeader: true,
    cell: (row) => (
      <span className="flex max-w-72 flex-col">
        <span className="truncate font-medium text-fg">{row.name}</span>
        <span className="truncate type-figure text-caption text-fg-muted">{routes.category(row.slug)}</span>
      </span>
    ),
  },
  {
    key: "description",
    header: "Description",
    hideBelow: "lg",
    className: "whitespace-normal",
    cell: (row) => <span className="line-clamp-2 max-w-[40ch] text-fg-muted">{row.description}</span>,
  },
  {
    key: "products",
    header: "Products",
    isNumeric: true,
    cell: (row) => (
      <span className="inline-flex flex-col items-end">
        <span>{formatCount(row.productCount)}</span>
        <span className="font-sans text-caption text-fg-muted">{formatCount(row.liveCount)} on sale</span>
      </span>
    ),
  },
  { key: "store", header: "In the store", cell: (row) => <StoreCell row={row} /> },
  {
    key: "updated",
    header: "Updated",
    hideBelow: "lg",
    cell: (row) => <time dateTime={row.updatedAt}>{formatOrderDate(row.updatedAt)}</time>,
  },
];

/**
 * Edit and Delete on each row, for a role that may change categories. The way to a held category's
 * products shows only to a role that may open the product list.
 */
function actionsColumn(canViewProducts: boolean): DataTableColumn<CategoryRowModel> {
  return {
    key: "actions",
    header: "Actions",
    isInteractive: true,
    cell: ({ parentOptions, ...row }) => {
      const isHeld = row.productCount > 0 || row.childCount > 0;
      const productsHref =
        canViewProducts && row.productCount > 0
          ? PRODUCT_LIST.href(PRODUCT_LIST.parse({}), { filters: { category: row.slug } })
          : null;
      return (
        <CategoryRowActions
          category={row}
          parentOptions={parentOptions}
          limits={CATALOG_LIMITS}
          holdMessage={isHeld ? categoryHoldMessage(row.name, row) : null}
          productsHref={productsHref}
          deleteAction={deleteCategoryAction.bind(null, row.id)}
        />
      );
    },
  };
}

export interface CategoryListViewProps {
  rows: readonly AdminCategoryRow[];
  /** The role may change categories (categories.manage): each row gets Edit and Delete. */
  canManage: boolean;
  /** The role may open the product list (products.view): a held category links to its products. */
  canViewProducts: boolean;
}

/** The categories in menu order, with what each holds and where the store shows it. */
export function CategoryListView({ rows, canManage, canViewProducts }: CategoryListViewProps) {
  const models = rows.map((row) => ({ ...row, parentOptions: canManage ? parentChoices(rows, row.id) : [] }));
  const columns = canManage ? [...BASE_COLUMNS, actionsColumn(canViewProducts)] : BASE_COLUMNS;
  return (
    <>
      <p className="mb-6 type-label text-fg-muted">
        <span className="type-figure text-fg">{formatCount(rows.length)}</span>{" "}
        {rows.length === 1 ? CATEGORY_NOUN.one : CATEGORY_NOUN.other}, in menu order
      </p>
      <DataTable
        caption="Categories"
        columns={columns}
        rows={models}
        rowKey={(row) => row.id}
        empty={
          <EmptyState
            title="No categories yet"
            description={
              canManage
                ? "Every product is filed under a category: add the first one with New category."
                : "Every product is filed under a category, and the shop has none yet."
            }
          />
        }
      />
    </>
  );
}

/**
 * The list's shape while it streams in: the columns every role sees. Not the actions column: the
 * skeleton renders before the session is read, so it cannot know the role, and an Actions header
 * would promise a role that may only look controls it never gets.
 */
export function CategoryListSkeleton() {
  return (
    <div>
      <Skeleton aria-hidden="true" className="mb-6 h-3.5 w-40" />
      <DataTableSkeleton columns={BASE_COLUMNS} label="Loading categories" rows={5} />
    </div>
  );
}
