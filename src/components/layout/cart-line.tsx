"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";

import { removeCartLineAction, updateCartLineAction } from "@/actions/cart";
import { ICON_PROPS } from "@/components/ui/icon";
import { Price } from "@/components/ui/price";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { announce, toast } from "@/components/ui/toast-store";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";
import { useCartStore } from "@/stores/cart-store";
import type { CartDTO, CartLineDTO } from "@/types/cart";
import type { ActionResult } from "@/types/action";

import { CutoutTile } from "./shell-image";

const UPDATE_ERROR = "Could not update your cart";

async function applyCartChange(change: () => Promise<ActionResult<CartDTO>>, spoken: string): Promise<void> {
  try {
    const result = await change();
    if (!result.ok) {
      toast({ tone: "error", title: UPDATE_ERROR, description: result.error.message });
      return;
    }
    useCartStore.getState().setCart(result.data);
    announce(spoken);
  } catch (error) {
    console.error("cart line change failed", error);
    toast({ tone: "error", title: UPDATE_ERROR, description: "Check your connection and try again." });
  }
}

function variantText(line: CartLineDTO): string {
  return [line.colorName, line.finish, line.size].filter(Boolean).join(", ");
}

interface CartLineProps {
  line: CartLineDTO;
  isHighlighted?: boolean;
}

/**
 * One line of the cart drawer: cut-out, name and variant, quantity stepper, line total and removal.
 * Changes go through the cart actions; the returned cart replaces the mirror. A line the server
 * flagged (sold out, quantity lowered) shows its message in place.
 */
export function CartLine({ line, isHighlighted = false }: CartLineProps) {
  const [isPending, startTransition] = useTransition();
  const isBuyable = !line.issues.includes("out_of_stock") && !line.issues.includes("unavailable");

  const setQuantity = (quantity: number) =>
    startTransition(() =>
      applyCartChange(
        () => updateCartLineAction({ lineId: line.id, quantity }),
        `${line.productName} quantity set to ${quantity}.`,
      ),
    );

  const remove = () =>
    startTransition(() =>
      applyCartChange(() => removeCartLineAction({ lineId: line.id }), `${line.productName} removed from your cart.`),
    );

  return (
    <article
      data-highlighted={isHighlighted}
      aria-busy={isPending}
      className={cn(
        "group/line relative grid grid-cols-[5.5rem_1fr] gap-4 py-5 transition-opacity duration-base",
        isPending && "opacity-60",
      )}
    >
      <span
        aria-hidden="true"
        className="absolute top-5 bottom-5 -left-6 w-px origin-top scale-y-0 bg-accent-line transition-transform duration-slow ease-out group-data-[highlighted=true]/line:scale-y-100"
      />
      <Link href={routes.product(line.productSlug)} tabIndex={-1} aria-hidden="true">
        <CutoutTile
          image={line.imageUrl ? { src: line.imageUrl, alt: "" } : null}
          sizes="5.5rem"
          ground="surface"
        />
      </Link>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="type-label text-fg-muted">{line.brandName}</span>
            <Link href={routes.product(line.productSlug)} className="text-small font-medium hover:underline">
              {line.productName}
            </Link>
            <span className="flex items-center gap-2 text-caption text-fg-muted">
              <span aria-hidden="true" className="size-2.5 rounded-full ring-1 ring-line-strong" style={{ backgroundColor: line.colorHex }} />
              {variantText(line)}
            </span>
          </div>
          <button
            type="button"
            onClick={remove}
            disabled={isPending}
            aria-label={`Remove ${line.productName} from your cart`}
            className="-mt-2.5 -mr-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-xs text-fg-muted transition-colors hover:bg-fg/6 hover:text-fg disabled:opacity-45"
          >
            <X {...ICON_PROPS} className="size-4" />
          </button>
        </div>
        {line.issueMessage ? <p className="text-caption text-warning">{line.issueMessage}</p> : null}
        <div className="flex items-center justify-between gap-3">
          {isBuyable ? (
            <QuantityStepper
              value={line.quantity}
              min={1}
              max={line.maxQuantity}
              onValueChange={setQuantity}
              isPending={isPending}
              label={`Quantity of ${line.productName}`}
            />
          ) : (
            <span className="type-label text-error">Not available</span>
          )}
          <Price amount={line.lineTotal} compareAt={line.compareAtPrice ? line.compareAtPrice * line.quantity : null} size="sm" />
        </div>
      </div>
    </article>
  );
}
