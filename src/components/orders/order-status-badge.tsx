import { Badge, type BadgeTone } from "@/components/ui/badge";
import { ORDER_STATUS_LABELS } from "@/domain/orders";
import type { OrderStatus } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

interface StatusStyle {
  tone: BadgeTone;
  /** Overrides the tone's text colour; the dot follows it (`bg-current`). */
  className?: string;
}

/**
 * Every status is a dot and a mono word, so a column of them reads like a legend. Blueprint marks an
 * order that is still moving (paid, packing, on its way), green a delivered one, amber one that needs
 * the customer (payment), and muted ink an order that has stopped.
 */
const STATUS_STYLES: Readonly<Record<OrderStatus, StatusStyle>> = {
  PENDING: { tone: "warning" },
  PAID: { tone: "success", className: "text-accent" },
  PROCESSING: { tone: "success", className: "text-accent" },
  SHIPPED: { tone: "success", className: "text-accent" },
  DELIVERED: { tone: "success" },
  CANCELLED: { tone: "success", className: "text-fg-muted" },
  REFUNDED: { tone: "success", className: "text-fg-muted" },
};

export interface OrderStatusBadgeProps {
  status: OrderStatus;
  className?: string;
}

/** The order's status in the store's one wording (`ORDER_STATUS_LABELS`): "Awaiting payment", "Shipped"… */
export function OrderStatusBadge({ status, className }: OrderStatusBadgeProps) {
  const style = STATUS_STYLES[status];
  return (
    <Badge tone={style.tone} className={cn(style.className, className)}>
      {ORDER_STATUS_LABELS[status]}
    </Badge>
  );
}
