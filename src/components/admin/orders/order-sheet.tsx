import { notFound } from "next/navigation";

import { AdminPageHeader, AdminPageHeaderSkeleton, Panel } from "@/components/admin/kit";
import { formatItemCount } from "@/components/orders";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ORDER_FIELD_LIMITS } from "@/lib/validation/admin/orders";
import { getAdminOrderSheet } from "@/server/admin";

import { OrderActions } from "./order-actions";
import { OrderActivity } from "./order-activity";
import { orderStanding } from "./order-format";
import { OrderNoteForm } from "./order-note-form";
import { OrderSheetItems } from "./order-sheet-items";
import { OrderBillingPanel, OrderCustomerPanel, OrderPaymentPanel, OrderShippingPanel } from "./order-sheet-facts";
import { OrderStatusStrip } from "./order-status-strip";
import { orderSteps } from "./order-steps";

/**
 * Phones read down one column: the next step, the items, the people and the money, then the
 * history. From lg the history moves under the items and the facts stand beside them; the last row
 * takes up whatever height the facts need, so the history starts right under the items.
 */
const GRID_CLASSES = "grid items-start gap-6 lg:grid-cols-12 lg:grid-rows-[auto_auto_1fr] lg:gap-8";
const MAIN_CLASSES = "lg:col-span-8 lg:col-start-1";
const ASIDE_CLASSES = "flex min-w-0 flex-col gap-6 lg:col-span-4 lg:col-start-9 lg:row-span-3 lg:row-start-1 lg:gap-8";

const SHIP_LIMITS = { carrier: ORDER_FIELD_LIMITS.carrier, trackingNumber: ORDER_FIELD_LIMITS.trackingNumber };

/**
 * One order, for the staff who pack it, ship it or settle it: the title block with its three
 * statuses, the steps the order can take now, what it holds and what it cost, who ordered and where
 * it goes, the payment, and the history with the internal notes. Reads the session, the id and the
 * order, so it renders under the page's <Suspense>; an unknown id is the admin's not-found page.
 * Everyone with orders.view reads the whole sheet; the steps, the note form and the links into other
 * areas show as the role allows (`sheet.allowed`, decided by the service).
 */
export async function OrderSheet({ params }: { params: Promise<{ orderId: string }> }) {
  await requirePermission("orders.view");
  const { orderId } = await params;
  const sheet = await getAdminOrderSheet(orderId);
  if (!sheet) notFound();

  const { order } = sheet;
  const idPrefix = `order-${order.id}`;
  const customerName = sheet.account?.name || `${order.shippingAddress.firstName} ${order.shippingAddress.lastName}`;
  const lead = [
    customerName.trim(),
    formatItemCount(order.itemCount),
    formatMoney(order.grandTotal, { currency: order.currency }),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <AdminPageHeader
        section="orders"
        crumbs={[{ label: order.number }]}
        title={
          <>
            <span className="sr-only">Order </span>
            <span className="type-figure">{order.number}</span>
          </>
        }
        lead={lead}
        className="mb-6 lg:mb-8"
      />
      <OrderStatusStrip order={order} provider={sheet.payments[0]?.provider ?? null} className="mb-8 lg:mb-10" />
      <div className={GRID_CLASSES}>
        <Panel title="Next step" id={`${idPrefix}-next`} index={1} className={cn(MAIN_CLASSES, "lg:row-start-1")}>
          <OrderActions
            orderId={order.id}
            orderNumber={order.number}
            expected={{
              status: order.status,
              paymentStatus: order.paymentStatus,
              fulfillmentStatus: order.fulfillmentStatus,
            }}
            standing={orderStanding(order.status, order.fulfillmentStatus)}
            customerNote={order.customerNote}
            steps={orderSteps(sheet)}
            withheldStepsNote={sheet.withheldStepsNote}
            carriers={sheet.carriers}
            shipLimits={SHIP_LIMITS}
          />
        </Panel>
        <Panel title="Items" id={`${idPrefix}-items`} index={2} className={cn(MAIN_CLASSES, "lg:row-start-2")}>
          <OrderSheetItems order={order} productIds={sheet.productIds} canOpenProducts={sheet.allowed.openProducts} />
        </Panel>
        <div className={ASIDE_CLASSES}>
          <OrderCustomerPanel sheet={sheet} id={`${idPrefix}-customer`} index={3} />
          <OrderShippingPanel sheet={sheet} id={`${idPrefix}-shipping`} index={4} />
          <OrderBillingPanel sheet={sheet} id={`${idPrefix}-billing`} index={5} />
          <OrderPaymentPanel sheet={sheet} id={`${idPrefix}-payment`} index={6} />
        </div>
        <Panel
          title="Timeline"
          id={`${idPrefix}-timeline`}
          index={7}
          className={cn(MAIN_CLASSES, "lg:row-start-3")}
          bodyClassName="flex flex-col gap-8"
        >
          {sheet.allowed.addNote ? <OrderNoteForm orderId={order.id} maxLength={ORDER_FIELD_LIMITS.note} /> : null}
          <OrderActivity events={sheet.events} />
        </Panel>
      </div>
    </>
  );
}

/** A panel's frame while the order loads: the title strip, then `lines` of text. */
function PanelSkeleton({ lines, className }: { lines: number; className?: string }) {
  return (
    <div className={cn("flex flex-col border border-line", className)}>
      <div className="flex min-h-11 items-center border-b border-line px-4 md:px-5">
        <Skeleton className="h-3 w-24" />
      </div>
      <div className="flex flex-col gap-3 p-4 md:p-5">
        {Array.from({ length: lines }, (_, index) => (
          <Skeleton key={index} className={cn("h-4", index % 3 === 2 ? "w-2/3" : "w-full")} />
        ))}
      </div>
    </div>
  );
}

const STRIP_CELLS = 4;

/** The order sheet while it loads: the trail back to the list at once, then the sheet's frames. */
export function OrderSheetSkeleton() {
  return (
    <>
      <AdminPageHeaderSkeleton section="orders" hasLead className="mb-6 lg:mb-8" />
      <div role="status">
        <span className="sr-only">Loading the order</span>
        <div aria-hidden="true" className="mb-8 grid grid-cols-2 border-y border-line md:grid-cols-4 lg:mb-10">
          {Array.from({ length: STRIP_CELLS }, (_, index) => (
            <div key={index} className="flex flex-col gap-2 py-4 pr-4 md:pl-5 md:first:pl-0">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-3 w-20" />
            </div>
          ))}
        </div>
        <div aria-hidden="true" className={GRID_CLASSES}>
          <PanelSkeleton lines={3} className={cn(MAIN_CLASSES, "lg:row-start-1")} />
          <PanelSkeleton lines={6} className={cn(MAIN_CLASSES, "lg:row-start-2")} />
          <div className={ASIDE_CLASSES}>
            <PanelSkeleton lines={4} />
            <PanelSkeleton lines={5} />
          </div>
        </div>
      </div>
    </>
  );
}
