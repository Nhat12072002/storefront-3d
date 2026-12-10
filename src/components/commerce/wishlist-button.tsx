"use client";

import { Heart } from "lucide-react";
import { useState } from "react";

import { toggleWishlistAction } from "@/actions/wishlist";
import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import { announce, toast } from "@/components/ui/toast-store";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";
import { selectIsSaved, useWishlistStore } from "@/stores/wishlist-store";

const ERROR_TITLE = "Could not update your wishlist";
const OFFLINE_MESSAGE = "Check your connection and try again.";

export interface WishlistButtonProps {
  productId: string;
  /** Preferred colourway to remember with the product (optional). */
  variantId?: string | null;
  productName: string;
  /** icon: a heart in a 44 px circle (cards, galleries). button: a labelled outline button. */
  appearance?: "icon" | "button";
  className?: string;
}

function useWishlistToggle(productId: string, variantId: string | null, productName: string) {
  const isSaved = useWishlistStore(selectIsSaved(productId));
  const [isPending, setIsPending] = useState(false);

  const toggle = async () => {
    if (isPending) return;
    setIsPending(true);
    // The heart answers at once; the server's list replaces the guess, or the guess is rolled back.
    const rollback = useWishlistStore.getState().toggleOptimistic(productId);
    try {
      const result = await toggleWishlistAction({ productId, variantId });
      if (!result.ok) {
        rollback();
        toast({ tone: "error", title: ERROR_TITLE, description: result.error.message });
        return;
      }
      useWishlistStore.getState().setProductIds(result.data.productIds);
      if (result.data.productIds.includes(productId)) {
        toast({ title: "Saved to your wishlist", description: productName, action: { label: "View wishlist", href: routes.wishlist() } });
      } else {
        announce(`${productName} removed from your wishlist`);
      }
    } catch (error) {
      rollback();
      console.error("toggleWishlistAction failed", { productId, error });
      toast({ tone: "error", title: ERROR_TITLE, description: OFFLINE_MESSAGE });
    } finally {
      setIsPending(false);
    }
  };

  return { isSaved, isPending, toggle };
}

/**
 * Saves a product to the wishlist or removes it. The heart fills in blueprint when saved; the change
 * shows at once and is rolled back if the server refuses. Saving confirms with a toast that links
 * to the wishlist; removing is announced to screen readers.
 */
export function WishlistButton({ productId, variantId = null, productName, appearance = "icon", className }: WishlistButtonProps) {
  const { isSaved, isPending, toggle } = useWishlistToggle(productId, variantId, productName);
  const heart = (
    <Heart
      {...ICON_PROPS}
      fill={isSaved ? "currentColor" : "none"}
      className={cn("size-5 transition-[color,fill,scale] duration-base ease-out", isSaved && "text-accent-line")}
    />
  );

  if (appearance === "button") {
    return (
      <Button variant="secondary" iconStart={heart} aria-busy={isPending || undefined} onClick={toggle} className={className}>
        {isSaved ? "Remove from wishlist" : "Save to wishlist"}
      </Button>
    );
  }

  return (
    <button
      type="button"
      aria-label={`Save ${productName} to your wishlist`}
      aria-pressed={isSaved}
      aria-busy={isPending || undefined}
      onClick={toggle}
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-fg transition-[background-color,color,scale] duration-base ease-standard hover:bg-fg/8 active:scale-90 active:bg-fg/12 disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
    >
      {heart}
    </button>
  );
}
