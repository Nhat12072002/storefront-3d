import { StatusBadge } from "@/components/admin/kit";
import type { ProductStatus } from "@/generated/prisma/enums";
import type { AdminStockLevel } from "@/server/admin/catalog/types";

import { PRODUCT_STATUS_LABELS, PRODUCT_STATUS_TONES, STOCK_LEVEL_LABELS, STOCK_LEVEL_TONES } from "./labels";

export function ProductStatusBadge({ status, className }: { status: ProductStatus; className?: string }) {
  return (
    <StatusBadge tone={PRODUCT_STATUS_TONES[status]} className={className}>
      {PRODUCT_STATUS_LABELS[status]}
    </StatusBadge>
  );
}

export function StockLevelBadge({ level, className }: { level: AdminStockLevel; className?: string }) {
  return (
    <StatusBadge tone={STOCK_LEVEL_TONES[level]} className={className}>
      {STOCK_LEVEL_LABELS[level]}
    </StatusBadge>
  );
}
