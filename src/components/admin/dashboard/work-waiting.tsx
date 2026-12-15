import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { formatCount, Panel } from "@/components/admin/kit";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { routes } from "@/config/routes";
import { ContactStatus, OrderStatus, ProductStatus, ReviewStatus } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { getDashboardWorkWaiting } from "@/server/admin";

import type { WorkWaitingLine } from "./panels";

const PANEL_ID = "overview-work-waiting";
const PANEL_TITLE = "Waiting now";

/** A list page with its filters, in the order the list's own links write them. */
function filtered(path: string, filters: Record<string, string>): string {
  return `${path}?${new URLSearchParams(filters)}`;
}

interface QueueLine {
  key: WorkWaitingLine;
  label: string;
  note: string;
  href: string;
}

/**
 * The lines of the queue, each a count with the list that holds exactly those records. The order
 * list filters by one status at a time, so the orders to fulfil (as the navigation counts them) are
 * the two steps they wait at.
 */
const QUEUE: readonly QueueLine[] = [
  {
    key: "ordersToPack",
    label: "Orders to pack",
    note: "Paid and waiting to be packed.",
    href: filtered(routes.adminOrders(), { status: OrderStatus.PAID }),
  },
  {
    key: "ordersBeingPacked",
    label: "Orders being packed",
    note: "Packing started, not yet with the carrier.",
    href: filtered(routes.adminOrders(), { status: OrderStatus.PROCESSING }),
  },
  {
    key: "newMessages",
    label: "New messages",
    note: "Sent through the contact form, not opened yet.",
    href: filtered(routes.adminMessages(), { status: ContactStatus.NEW }),
  },
  {
    key: "reviewsPending",
    label: "Reviews to moderate",
    note: "Held back from the store until someone decides.",
    href: filtered(routes.adminReviews(), { status: ReviewStatus.PENDING }),
  },
  {
    key: "productsLowOnStock",
    label: "Products low on stock",
    note: "On sale, with a variant at or under its threshold.",
    href: filtered(routes.adminProducts(), { status: ProductStatus.ACTIVE, stock: "low" }),
  },
  {
    key: "productsSoldOut",
    label: "Products sold out",
    note: "On sale, with nothing left to sell.",
    href: filtered(routes.adminProducts(), { status: ProductStatus.ACTIVE, stock: "out" }),
  },
];

const LINE_CLASSES =
  "grid min-h-16 grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line px-4 py-3 md:px-5";

export interface WorkWaitingProps {
  /** The panel's number on the overview, by what shows. */
  index: number;
}

/**
 * What needs doing across the store, as a queue of links: each line a count and the filtered list
 * behind it. A line with nothing waiting stays, quieter, so the queue keeps its shape; a line the
 * role may not see (its count is null: the role cannot open that list) is left out. Reads the
 * session and live counts, so it streams in under its own <Suspense>.
 */
export async function WorkWaiting({ index }: WorkWaitingProps) {
  const counts = await getDashboardWorkWaiting();
  const lines = QUEUE.flatMap((line) => {
    const count = counts[line.key];
    return count === null ? [] : [{ ...line, count }];
  });
  return (
    <Panel id={PANEL_ID} index={index} title={PANEL_TITLE} bodyClassName="p-0">
      <ul className="-mb-px">
        {lines.map(({ count, ...line }) => (
          <li key={line.key}>
            <Link
              href={line.href}
              className={cn(
                LINE_CLASSES,
                "group/line transition-colors duration-base hover:bg-fg/4 focus-visible:-outline-offset-2",
              )}
            >
              <span
                className={cn(
                  "type-figure text-title-sm font-light",
                  count > 0 ? "text-fg" : "text-fg-muted",
                )}
              >
                {formatCount(count)}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-small font-medium text-fg">{line.label}</span>
                <span className="text-caption text-fg-muted">{line.note}</span>
              </span>
              <ArrowRight
                {...ICON_PROPS}
                className="size-4 text-fg-muted transition-transform duration-base ease-out group-hover/line:translate-x-0.5 group-hover/line:text-fg"
              />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export interface WorkWaitingSkeletonProps extends WorkWaitingProps {
  /** The lines the role will see (visibleWorkLines), so the queue streams in at its own length. */
  lines: readonly WorkWaitingLine[];
}

/** The queue's lines while the counts stream in. */
export function WorkWaitingSkeleton({ index, lines }: WorkWaitingSkeletonProps) {
  return (
    <Panel index={index} title={PANEL_TITLE} bodyClassName="p-0">
      <div role="status">
        <VisuallyHidden>Loading the work waiting</VisuallyHidden>
        <div aria-hidden="true" className="-mb-px">
          {lines.map((line) => (
            <div key={line} className={LINE_CLASSES}>
              <Skeleton className="h-6 w-8" />
              <span className="flex flex-col gap-1.5">
                <Skeleton className="h-3.5 w-36" />
                <Skeleton className="h-3 w-48 max-w-full" />
              </span>
              <span className="size-4" />
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}
