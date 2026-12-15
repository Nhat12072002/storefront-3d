import { Archive, ArrowUpRight } from "lucide-react";

import { archiveProductAction } from "@/actions/admin/catalog";
import {
  AdminPageHeader,
  AdminPageHeaderSkeleton,
  ConfirmDialog,
  formatCount,
  formatCountNoun,
  StatGrid,
  StatGridSkeleton,
  StatTile,
} from "@/components/admin/kit";
import { formatOrderDate } from "@/components/orders";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { routes } from "@/config/routes";
import { formatMoney } from "@/lib/money";
import { sheetStockLevel, type AdminProductSheet } from "@/server/admin";

import { ProductStatusBadge } from "./badges";
import { formatPriceRange, STOCK_LEVEL_LABELS } from "./labels";

const REVIEW_NOUN = { one: "review", other: "reviews" };
const VARIANT_NOUN = { one: "variant", other: "variants" };

/** Where the product stands with the store, in one sentence under its name. */
function visibilityLine(sheet: AdminProductSheet): string {
  if (sheet.isVisible) {
    return sheet.publishedAt ? `On sale in the store since ${formatOrderDate(sheet.publishedAt)}.` : "On sale in the store.";
  }
  if (sheet.status === "DRAFT") return "A draft: the store does not show it yet.";
  if (sheet.status === "ARCHIVED") return "Archived: the store no longer shows it.";
  return "Active, but out of the store until it has a variant.";
}

/** The product's name, status and place in the store, with View in store and, for a role that may archive, Archive. */
export function ProductSheetHeader({ sheet }: { sheet: AdminProductSheet }) {
  const actions = (
    <>
      {sheet.isVisible ? (
        <ButtonLink
          href={routes.product(sheet.slug)}
          target="_blank"
          rel="noopener"
          variant="secondary"
          size="sm"
          isMagnetic={false}
          iconEnd={<ArrowUpRight {...ICON_PROPS} className="size-4" />}
        >
          View in store
          <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
        </ButtonLink>
      ) : null}
      {sheet.status === "ARCHIVED" || !sheet.access.canArchive ? null : (
        <ConfirmDialog
          triggerLabel="Archive"
          triggerIcon={<Archive {...ICON_PROPS} className="size-4" />}
          title={`Archive ${sheet.name}?`}
          description={
            sheet.isVisible
              ? "It leaves the store: its page, the shop, search and the home rails. Its orders and reviews keep it, and this sheet can bring it back as a draft or active."
              : "It is set aside, out of the store as it is now. This sheet can bring it back as a draft or active."
          }
          confirmLabel="Archive product"
          action={archiveProductAction.bind(null, sheet.id)}
          successMessage={`${sheet.name} is archived.`}
        />
      )}
    </>
  );
  return (
    <AdminPageHeader
      section="products"
      crumbs={[{ label: sheet.name }]}
      title={sheet.name}
      meta={<ProductStatusBadge status={sheet.status} />}
      lead={`${sheet.brandName} · ${sheet.categoryName}. ${visibilityLine(sheet)}`}
      actions={actions}
    />
  );
}

/** Price, units on the shelf, sales and rating: the product at a glance, above its sheet. */
export function ProductSheetSummary({ sheet }: { sheet: AdminProductSheet }) {
  const prices = sheet.variants.map((variant) => variant.effectivePrice);
  const minPrice = prices.length > 0 ? Math.min(...prices) : sheet.basePrice;
  const maxPrice = prices.length > 0 ? Math.max(...prices) : sheet.basePrice;
  const available = sheet.variants.reduce((total, variant) => total + Math.max(0, variant.stock - variant.reserved), 0);
  return (
    <StatGrid label={`${sheet.name} at a glance`} className="mb-10">
      <StatTile
        label="Price"
        value={formatPriceRange(minPrice, maxPrice)}
        note={sheet.compareAtPrice === null ? "No compare-at price" : `Compare at ${formatMoney(sheet.compareAtPrice)}`}
      />
      <StatTile
        label="On the shelf"
        value={formatCount(available)}
        note={`${STOCK_LEVEL_LABELS[sheetStockLevel(sheet)]} · ${formatCountNoun(sheet.variants.length, VARIANT_NOUN)}`}
      />
      <StatTile label="Sold" value={formatCount(sheet.salesCount)} note="Units since it went on sale" />
      <StatTile
        label="Rating"
        value={sheet.ratingCount > 0 ? sheet.ratingAverage.toFixed(1) : "—"}
        note={sheet.ratingCount > 0 ? formatCountNoun(sheet.ratingCount, REVIEW_NOUN) : "No reviews yet"}
      />
    </StatGrid>
  );
}

export function ProductSheetSkeleton() {
  return (
    <>
      <AdminPageHeaderSkeleton section="products" hasLead />
      <StatGridSkeleton className="mb-10" />
    </>
  );
}
