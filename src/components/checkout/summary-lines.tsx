import { AlertCircle } from "lucide-react";
import Image from "next/image";

import { ICON_PROPS } from "@/components/ui/icon";
import { Price } from "@/components/ui/price";
import type { CartLineDTO } from "@/types/cart";

/** Rendered width of a summary thumbnail in CSS pixels (next/image picks the file from it). */
const THUMBNAIL_SIZES = "72px";

function LineThumbnail({ line }: { line: CartLineDTO }) {
  return (
    <div className="relative size-[4.5rem] shrink-0 rounded-xs bg-stone">
      {line.imageUrl ? (
        <Image src={line.imageUrl} alt="" fill sizes={THUMBNAIL_SIZES} className="object-contain p-1.5" />
      ) : null}
      <span className="type-figure absolute -top-2 -right-2 inline-flex size-6 items-center justify-center rounded-full bg-band text-label text-paper">
        <span className="sr-only">Quantity </span>
        {line.quantity}
      </span>
    </div>
  );
}

/**
 * The lines of the order, read only: picture on a stone tile with the quantity on its corner, name,
 * option and line total. A line the server flagged (sold out, quantity lowered) says why in words.
 */
export function SummaryLines({ lines }: { lines: readonly CartLineDTO[] }) {
  return (
    <ul className="flex flex-col">
      {lines.map((line) => (
        <li key={line.id} className="flex items-start gap-4 border-t border-line py-4 first:border-t-0 first:pt-0">
          <LineThumbnail line={line} />
          <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1">
            <p className="text-small font-medium text-fg">{line.productName}</p>
            <p className="text-caption text-fg-muted">{line.variantName}</p>
            {line.issueMessage ? (
              <p className="mt-1 flex items-start gap-1.5 text-caption text-warning">
                <AlertCircle {...ICON_PROPS} className="mt-px size-3.5 shrink-0" />
                {line.issueMessage}
              </p>
            ) : null}
          </div>
          <Price amount={line.lineTotal} size="sm" className="pt-1" />
        </li>
      ))}
    </ul>
  );
}
