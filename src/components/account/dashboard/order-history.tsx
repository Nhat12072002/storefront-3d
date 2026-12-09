import { ButtonLink } from "@/components/ui/button-link";
import { Pagination } from "@/components/ui/pagination";
import { TextLink } from "@/components/ui/text-link";
import { listingSearchParams, routes } from "@/config/routes";
import { padFigure } from "@/lib/utils";
import type { OrderHistoryDTO } from "@/types/order";

import { AccountHeading } from "./account-heading";
import { OrderList, OrderListSkeleton } from "./order-list";

const PAGE_PARAM = "page";

/** The orders page URL for a page number; page 1 is the bare path. */
function orderHistoryHref(page: number): string {
  if (page <= 1) return routes.accountOrders();
  return `${routes.accountOrders()}?${new URLSearchParams({ [PAGE_PARAM]: String(page) }).toString()}`;
}

function OrdersEmpty() {
  return (
    <div className="mt-10 flex flex-col items-start gap-6 border-t border-line py-16 md:mt-14 md:py-24">
      <p className="max-w-[18ch] text-headline">No orders yet.</p>
      <p className="max-w-[46ch] text-lead text-fg-muted">
        Orders you place while signed in appear here, with every step from the bench to your door.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-6">
        <ButtonLink href={`${routes.shop()}${listingSearchParams({ sort: "best-selling" })}`} size="lg">
          Shop best sellers
        </ButtonLink>
        <TextLink href={routes.trackOrder()} variant="standalone">
          Track a guest order
        </TextLink>
      </div>
    </div>
  );
}

/** "Orders 11–12 of 12", in the mono of the drawings. */
function RangeNote({ history }: { history: OrderHistoryDTO }) {
  const first = (history.page - 1) * history.pageSize + 1;
  const last = first + history.items.length - 1;
  return (
    <p className="type-label text-fg-muted">
      Orders{" "}
      <span className="type-figure text-fg">
        {padFigure(first)}–{padFigure(last)}
      </span>{" "}
      of <span className="type-figure text-fg">{padFigure(history.total)}</span>
    </p>
  );
}

/**
 * The order history: the count in the heading, then one row per order (newest first), the
 * pagination, and where to look for an order placed without signing in.
 */
export function OrderHistory({ history }: { history: OrderHistoryDTO }) {
  // One id per page of the history: another page of it can stay in the document, hidden (Activity).
  const headingId = `account-orders-${history.page}-title`;
  const title = <AccountHeading id={headingId} title="Orders" figure={{ value: history.total, label: "placed" }} />;
  if (history.total === 0) {
    return (
      <>
        {title}
        <OrdersEmpty />
      </>
    );
  }
  return (
    <>
      {title}
      <p className="mt-6 max-w-[46ch] text-lead text-fg-muted md:mt-8">
        Open an order to follow it step by step, or to cancel it while nothing is packed.
      </p>
      <OrderList orders={history.items} labelledBy={headingId} hasHead className="mt-12 md:mt-16" />
      <div className="mt-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-8">
        <RangeNote history={history} />
        <Pagination
          page={history.page}
          pageCount={history.pageCount}
          hrefForPage={orderHistoryHref}
          className="md:min-w-96"
        />
      </div>
      <p className="mt-14 max-w-[52ch] border-t border-line pt-6 text-small text-fg-muted md:mt-20">
        Placed an order without signing in? It stays out of this list.{" "}
        <TextLink href={routes.trackOrder()}>Track it with its number and email</TextLink>.
      </p>
    </>
  );
}

/** The heading in place and rows in the shape of orders while the history streams in. */
export function OrderHistorySkeleton() {
  return (
    <>
      <AccountHeading title="Orders" />
      <OrderListSkeleton className="mt-12 md:mt-16" rows={4} />
    </>
  );
}
