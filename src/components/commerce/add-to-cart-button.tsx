"use client";

import { Check, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ButtonSize, ButtonVariant } from "@/components/ui/button-styles";
import { IconButton } from "@/components/ui/icon-button";
import { ICON_PROPS } from "@/components/ui/icon";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import type { CartDTO } from "@/types/cart";

import { useAddToCart } from "./use-add-to-cart";

const DEFAULT_LABEL = "Add to cart";
const ADDED_LABEL = "Added";

export interface AddToCartButtonProps {
  variantId: string;
  /** Units to add. Defaults to 1; the server fits it to stock and the per-line limit. */
  quantity?: number;
  disabled?: boolean;
  className?: string;
  /** Visible words. Defaults to "Add to cart". */
  label?: string;
  /** Names the product for screen readers when several buttons share a page (cards). */
  productName?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** icon: a 44 px circle with a plus, for cards on touch screens. */
  appearance?: "button" | "icon";
  /** Open the cart drawer on the new line after adding. Defaults to true. */
  shouldOpenDrawer?: boolean;
  onAdded?: (cart: CartDTO) => void;
}

/**
 * Adds a variant to the cart through addToCartAction, mirrors the returned cart into the store and
 * opens the drawer; failures show a toast with the server's reason. Pending shows a spinner and
 * ignores repeat clicks; success says "Added" for a moment.
 */
export function AddToCartButton({
  variantId,
  quantity = 1,
  disabled = false,
  className,
  label = DEFAULT_LABEL,
  productName,
  variant = "primary",
  size = "md",
  appearance = "button",
  shouldOpenDrawer = true,
  onAdded,
}: AddToCartButtonProps) {
  const { status, add } = useAddToCart({ variantId, quantity, productName, shouldOpenDrawer, onAdded });
  const isPending = status === "pending";
  const isAdded = status === "added";

  if (appearance === "icon") {
    const icon = isPending ? <Spinner /> : isAdded ? <Check {...ICON_PROPS} className="size-5" /> : <Plus {...ICON_PROPS} className="size-5" />;
    return (
      <IconButton
        label={productName ? `${label}: ${productName}` : label}
        icon={icon}
        variant="solid"
        shape="circle"
        disabled={disabled}
        aria-busy={isPending || undefined}
        onClick={add}
        className={className}
      />
    );
  }

  return (
    <Button
      variant={variant}
      size={size}
      disabled={disabled}
      isLoading={isPending}
      iconStart={isAdded ? <Check {...ICON_PROPS} className="size-4" /> : undefined}
      onClick={add}
      className={cn(className)}
    >
      {isAdded ? ADDED_LABEL : label}
      {productName && !isAdded ? <span className="sr-only">: {productName}</span> : null}
    </Button>
  );
}
