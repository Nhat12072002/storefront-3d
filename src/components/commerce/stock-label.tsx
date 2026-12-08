import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { StockStatus } from "@/types/catalog";

/** Below this many units a low-stock label names the number ("Only 3 left"); above it says "Low stock". */
const COUNTED_STOCK_LIMIT = 9;

const TONES: Record<StockStatus, BadgeTone> = {
  in_stock: "success",
  low_stock: "warning",
  out_of_stock: "error",
  backorder: "warning",
};

export interface StockLabelProps {
  status: StockStatus;
  /** Units that can be bought now (VariantDTO.stock.available). Sharpens the low-stock wording. */
  quantity?: number;
  className?: string;
}

/** The words of a stock status, worded the same way on every page. */
export function stockLabelText(status: StockStatus, quantity?: number): string {
  switch (status) {
    case "in_stock":
      return "In stock";
    case "low_stock":
      return quantity !== undefined && quantity > 0 && quantity <= COUNTED_STOCK_LIMIT
        ? `Only ${quantity} left`
        : "Low stock";
    case "out_of_stock":
      return "Sold out";
    case "backorder":
      return "On backorder";
  }
}

/** Stock status as a status badge: a tone dot and words, never colour alone. */
export function StockLabel({ status, quantity, className }: StockLabelProps) {
  return (
    <Badge tone={TONES[status]} className={className}>
      {stockLabelText(status, quantity)}
    </Badge>
  );
}
