"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";

import { setCartQuoteAction } from "@/actions/cart";
import { useCartStore } from "@/stores/cart-store";
import type { CartQuoteDTO, ShippingDestination } from "@/types/cart";

export interface QuoteRequest {
  destination: ShippingDestination;
  shippingMethodCode: string | null;
}

export interface CheckoutQuote {
  quote: CartQuoteDTO;
  /** The method shown as chosen: the one just pressed while the server reprices, else the quote's. */
  selectedMethodCode: string | null;
  /** True while the server reprices for a new country, state or method. */
  isUpdating: boolean;
  /** The server's sentence about the last change ("That shipping method does not deliver to …"). */
  notice: string | null;
  requestQuote: (request: QuoteRequest) => void;
}

/** True when the quote is already priced for this country and state. */
export function isQuotedFor(quote: CartQuoteDTO, destination: ShippingDestination): boolean {
  const quoted = quote.destination;
  if (!quoted || quoted.country !== destination.country) return false;
  return (quoted.region ?? "") === (destination.region ?? "").toUpperCase();
}

/**
 * The shipping options and totals checkout shows, kept in step with the address form. Each change of
 * country, state or method asks the server for a new quote: the server prices, the page never does,
 * so the total on screen is the total the order is placed for. Only the newest answer is kept when
 * several overlap. A server render after another action (a coupon, a refused order) replaces the
 * quote as well, since it is just as fresh.
 */
export function useCheckoutQuote(serverQuote: CartQuoteDTO): CheckoutQuote {
  const [quote, setQuote] = useState(serverQuote);
  const [renderedServerQuote, setRenderedServerQuote] = useState(serverQuote);
  const [notice, setNotice] = useState<string | null>(null);
  const [isUpdating, startTransition] = useTransition();
  const [selectedMethodCode, setOptimisticMethod] = useOptimistic(quote.selectedShippingMethodCode);
  const latestRequestRef = useRef(0);

  // A new server render (refresh after an action) is the freshest quote there is.
  if (serverQuote !== renderedServerQuote) {
    setRenderedServerQuote(serverQuote);
    setQuote(serverQuote);
  }

  const requestQuote = (request: QuoteRequest) => {
    latestRequestRef.current += 1;
    const requestId = latestRequestRef.current;
    startTransition(async () => {
      if (request.shippingMethodCode) setOptimisticMethod(request.shippingMethodCode);
      const result = await setCartQuoteAction(request);
      if (requestId !== latestRequestRef.current) return;
      if (!result.ok) {
        setNotice(result.error.message);
        return;
      }
      setQuote(result.data);
      setNotice(result.message ?? null);
      useCartStore.getState().setCart(result.data.cart);
    });
  };

  return { quote, selectedMethodCode, isUpdating, notice, requestQuote };
}
