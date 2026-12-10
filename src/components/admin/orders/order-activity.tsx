import { formatOrderDateTime } from "@/components/orders";
import { cn } from "@/lib/utils";
import type { AdminOrderEvent } from "@/server/admin";

import { eventTypeLabel } from "./order-format";

export interface OrderActivityProps {
  /** The timeline, newest first. */
  events: readonly AdminOrderEvent[];
  className?: string;
}

/**
 * The order's history, newest first: every change of the order and the parcel, the payment's news,
 * and the staff's internal notes, each with its time and, when staff made it, who did. Notes carry
 * a blueprint rule and keep their line breaks; the customer never sees them.
 */
export function OrderActivity({ events, className }: OrderActivityProps) {
  if (events.length === 0) {
    return <p className={cn("text-small text-fg-muted", className)}>Nothing has been recorded for this order yet.</p>;
  }
  return (
    <ol aria-label="Order history, newest first" className={cn("border-t border-line", className)}>
      {events.map((event) => (
        <li
          key={event.id}
          className="grid gap-1.5 border-b border-line py-4 last:border-b-0 last:pb-0 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] sm:gap-6"
        >
          <time dateTime={event.createdAt} className="type-figure text-caption text-fg-muted sm:pt-px">
            {formatOrderDateTime(event.createdAt)}
          </time>
          <div className={cn("flex min-w-0 flex-col gap-1", event.isNote && "border-l-2 border-accent-line pl-4")}>
            <p className={cn("type-label", event.isNote ? "text-accent" : "text-fg-muted")}>
              {event.isNote ? "Internal note" : eventTypeLabel(event.type)}
              {event.actorName ? <span className="text-fg-muted"> · {event.actorName}</span> : null}
            </p>
            <p className={cn("text-small text-fg wrap-break-word", event.isNote && "whitespace-pre-line")}>
              {event.message}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
