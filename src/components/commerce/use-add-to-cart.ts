"use client";

import { useEffect, useRef, useState } from "react";

import { addToCartAction } from "@/actions/cart";
import { announce, toast } from "@/components/ui/toast-store";
import { useCartStore } from "@/stores/cart-store";
import type { CartDTO } from "@/types/cart";

/** How long the button says "Added" before it returns to rest. */
const ADDED_STATE_MS = 1800;
const ERROR_TITLE = "Could not add to your cart";
const OFFLINE_MESSAGE = "Check your connection and try again.";

export type AddToCartStatus = "idle" | "pending" | "added";

export interface UseAddToCartOptions {
  variantId: string;
  quantity?: number;
  /** Product name for the spoken confirmation ("Sotto One added to your cart"). */
  productName?: string;
  /** Open the cart drawer on the new line after adding. */
  shouldOpenDrawer?: boolean;
  onAdded?: (cart: CartDTO) => void;
}

function itemCountPhrase(count: number): string {
  return `Your cart has ${count} ${count === 1 ? "item" : "items"}.`;
}

/** Mirrors the new cart, opens the drawer and tells the shopper what happened. */
function reportAdded(cart: CartDTO, options: UseAddToCartOptions): void {
  const { setCart, openDrawer } = useCartStore.getState();
  setCart(cart);
  const line = cart.lines.find((candidate) => candidate.variantId === options.variantId);
  if (options.shouldOpenDrawer !== false) openDrawer(line?.id ?? null);
  // A lowered quantity (stock ran short) is news the shopper must see, not only hear.
  if (line?.issueMessage) {
    toast({ title: "Added with a change", description: line.issueMessage });
    return;
  }
  announce(`${options.productName ?? "Item"} added to your cart. ${itemCountPhrase(cart.totals.itemCount)}`);
}

/**
 * The add-to-cart flow shared by AddToCartButton and QuickView: calls the Server Action, mirrors the
 * returned cart into the store, opens the drawer on the new line, announces the result and shows
 * a toast when it fails. `status` drives the pending and "Added" states of the control.
 */
export function useAddToCart(options: UseAddToCartOptions) {
  const [status, setStatus] = useState<AddToCartStatus>("idle");
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const add = async () => {
    if (status === "pending") return;
    window.clearTimeout(timerRef.current);
    setStatus("pending");
    try {
      const result = await addToCartAction({ variantId: options.variantId, quantity: options.quantity ?? 1 });
      if (!result.ok) {
        setStatus("idle");
        toast({ tone: "error", title: ERROR_TITLE, description: result.error.message });
        return;
      }
      reportAdded(result.data, options);
      setStatus("added");
      timerRef.current = window.setTimeout(() => setStatus("idle"), ADDED_STATE_MS);
      options.onAdded?.(result.data);
    } catch (error) {
      console.error("addToCartAction failed", { variantId: options.variantId, error });
      setStatus("idle");
      toast({ tone: "error", title: ERROR_TITLE, description: OFFLINE_MESSAGE });
    }
  };

  return { status, add };
}
