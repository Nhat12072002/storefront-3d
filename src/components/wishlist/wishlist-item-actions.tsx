"use client";

import { ShoppingBag } from "lucide-react";
import { useTransition } from "react";

import { moveWishlistItemToCartAction, removeWishlistItemAction } from "@/actions/wishlist";
import { ChooseOptionsLink } from "@/components/commerce/choose-options-link";
import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import { announce, toast } from "@/components/ui/toast-store";
import { useCartStore } from "@/stores/cart-store";
import { useWishlistStore } from "@/stores/wishlist-store";
import type { WishlistItemDTO } from "@/types/cart";

const OFFLINE_MESSAGE = "Check your connection and try again.";

/**
 * What a saved piece can do next: go into the cart (in its saved colourway), or leave the list. A
 * product with several options and none saved offers "Choose options" instead, and a sold-out one
 * says so. Both actions re-render the page on the server, so the piece leaves the grid on its own.
 */
export function WishlistItemActions({ item }: { item: WishlistItemDTO }) {
  const { product, variantId } = item;
  const [isMoving, startMove] = useTransition();
  const [isRemoving, startRemove] = useTransition();
  const input = { productId: product.id, variantId };
  const isSoldOut = product.stockStatus === "out_of_stock";
  // A saved colourway pins one exact option; without one, a product with several needs a choice first.
  const needsChoice = product.requiresOptionChoice && variantId === null;

  const moveToCart = () =>
    startMove(async () => {
      try {
        const result = await moveWishlistItemToCartAction(input);
        if (!result.ok) {
          toast({ tone: "error", title: "Could not move it to your cart", description: result.error.message });
          return;
        }
        useWishlistStore.getState().setProductIds(result.data.productIds);
        const { setCart, openDrawer } = useCartStore.getState();
        setCart(result.data.cart);
        openDrawer(result.data.cart.lines.find((line) => line.productId === product.id)?.id ?? null);
        announce(`${product.name} moved to your cart.`);
      } catch {
        toast({ tone: "error", title: "Could not move it to your cart", description: OFFLINE_MESSAGE });
      }
    });

  const remove = () =>
    startRemove(async () => {
      try {
        const result = await removeWishlistItemAction(input);
        if (!result.ok) {
          toast({ tone: "error", title: "Could not remove it", description: result.error.message });
          return;
        }
        useWishlistStore.getState().setProductIds(result.data.productIds);
        announce(`${product.name} removed from your wishlist.`);
      } catch {
        toast({ tone: "error", title: "Could not remove it", description: OFFLINE_MESSAGE });
      }
    });

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {needsChoice ? (
        <ChooseOptionsLink slug={product.slug} productName={product.name} variant="secondary" size="sm" />
      ) : (
        <Button
          variant="secondary"
          size="sm"
          iconStart={<ShoppingBag {...ICON_PROPS} className="size-4" />}
          isLoading={isMoving}
          disabled={isRemoving || isSoldOut}
          onClick={moveToCart}
        >
          {isSoldOut ? "Sold out" : "Move to cart"}
        </Button>
      )}
      <Button variant="link" size="sm" isLoading={isRemoving} disabled={isMoving} onClick={remove}>
        Remove
      </Button>
    </div>
  );
}
