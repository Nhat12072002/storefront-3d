import Link from "next/link";

import {
  DataTable,
  DataTableSkeleton,
  EmptyState,
  formatCount,
  Panel,
  type DataTableColumn,
  type DataTableColumnShape,
} from "@/components/admin/kit";
import { routes } from "@/config/routes";
import { formatMoney } from "@/lib/money";
import { padFigure } from "@/lib/utils";
import { BEST_SELLER_LIMIT, getBestSellers, type BestSeller } from "@/server/admin";

import type { RawSearchParams } from "../kit/list-query";
import { parseDashboardPeriod, periodLabel } from "./period";

const PANEL_ID = "overview-best-sellers";
const PANEL_TITLE = "Best sellers";

interface RankedSeller extends BestSeller {
  rank: number;
  /** Units as a share of the leader's, for the meter. */
  share: number;
  /** The product still exists and the role may open products: the name links to its sheet. */
  isLinked: boolean;
}

/**
 * The product link spreads over its row through its ::after (DataTable rows are positioned), like
 * the kit's row links, so the whole row is the target; the focus ring is drawn on that overlay.
 * The rows are not DataTable row links because a deleted product has no page to open.
 */
const PRODUCT_LINK_CLASSES =
  "min-w-0 truncate font-medium text-fg underline decoration-transparent underline-offset-[0.22em] transition-[text-decoration-color] duration-base group-hover/row:decoration-current after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring";

/** The product's name, linked to its admin page while it exists and the role may open it. */
function ProductName({ seller }: { seller: RankedSeller }) {
  return (
    <span className="flex min-w-0 items-center gap-4">
      <span className="type-figure text-fg-muted">{padFigure(seller.rank)}</span>
      {seller.isLinked ? (
        <Link href={routes.adminProduct(seller.productId)} className={PRODUCT_LINK_CLASSES}>
          {seller.name}
        </Link>
      ) : (
        <span className="min-w-0 truncate">{seller.name}</span>
      )}
    </span>
  );
}

/**
 * The units of a product with a meter beside them: one blueprint bar per row on a lighter track of
 * the same hue, as long as the units against the leader's, so the ranks read at a glance. The
 * figure carries the value; the meter is drawing only.
 */
function UnitsMeter({ seller }: { seller: RankedSeller }) {
  return (
    <span className="inline-flex items-center justify-end gap-3">
      <span aria-hidden="true" className="relative hidden h-1 w-20 rounded-full bg-accent-line/15 sm:block lg:w-28">
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-accent-line"
          style={{ width: `${seller.share * 100}%` }}
        />
      </span>
      <span>{formatCount(seller.units)}</span>
    </span>
  );
}

const COLUMNS: readonly DataTableColumn<RankedSeller>[] = [
  {
    key: "product",
    header: "Product",
    isRowHeader: true,
    cell: (seller) => <ProductName seller={seller} />,
    className: "w-full max-w-0",
  },
  { key: "units", header: "Units", isNumeric: true, cell: (seller) => <UnitsMeter seller={seller} /> },
  { key: "revenue", header: "Revenue", isNumeric: true, cell: (seller) => formatMoney(seller.revenue) },
];

const SKELETON_COLUMNS: readonly DataTableColumnShape[] = COLUMNS;

export interface BestSellersProps {
  searchParams: Promise<RawSearchParams>;
  /** The panel's number on the overview, by what shows. */
  index: number;
  /** The role holds products.view: names link to the product sheets; otherwise they are plain text. */
  canOpenProducts: boolean;
}

/**
 * The period's best-selling products by units, with what they brought in. Needs reports.view, which
 * the read checks; the names link into Products only for a role that may open it. Reads the session,
 * the URL and the order lines, so it streams in under its own <Suspense>.
 */
export async function BestSellers({ searchParams, index, canOpenProducts }: BestSellersProps) {
  const period = parseDashboardPeriod(await searchParams);
  const sellers = await getBestSellers(period);
  const leaderUnits = sellers[0]?.units ?? 0;
  const rows: RankedSeller[] = sellers.map((seller, position) => ({
    ...seller,
    rank: position + 1,
    share: leaderUnits > 0 ? seller.units / leaderUnits : 0,
    isLinked: canOpenProducts && seller.isListed,
  }));

  return (
    <Panel
      id={PANEL_ID}
      index={index}
      title={PANEL_TITLE}
      actions={<p className="mr-2 type-label text-fg-muted">{periodLabel(period)}</p>}
    >
      <DataTable
        caption={`Best sellers, ${periodLabel(period).toLowerCase()}, by units sold`}
        columns={COLUMNS}
        rows={rows}
        rowKey={(seller) => seller.productId}
        empty={
          <EmptyState
            label="No sales yet"
            title="Nothing has sold in this period."
            description="Products show here once their orders are paid, ranked by the units sold."
          />
        }
      />
      {rows.length > 0 ? (
        <p className="mt-3 text-caption text-fg-muted">Revenue: item totals before order discounts, without shipping and tax.</p>
      ) : null}
    </Panel>
  );
}

/** The panel and its rows while the best sellers stream in. */
export function BestSellersSkeleton({ index }: Pick<BestSellersProps, "index">) {
  return (
    <Panel index={index} title={PANEL_TITLE}>
      <DataTableSkeleton columns={SKELETON_COLUMNS} label="Loading the best sellers" rows={BEST_SELLER_LIMIT} />
    </Panel>
  );
}
