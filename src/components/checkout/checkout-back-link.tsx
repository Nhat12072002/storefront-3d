"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { ICON_PROPS } from "@/components/ui/icon";
import { routes } from "@/config/routes";

/**
 * The checkout shell's way out. While the order is open it leads back to the cart; once the order
 * is placed the cart is empty, so the confirmation page leads back to the shop instead.
 */
export function CheckoutBackLink() {
  const isPlaced = usePathname().startsWith(`${routes.checkout()}/success`);
  const href = isPlaced ? routes.shop() : routes.cart();
  const label = isPlaced ? "Continue shopping" : "Back to cart";

  return (
    <Link
      href={href}
      className="group/back inline-flex min-h-11 items-center gap-2 justify-self-end text-small font-medium text-fg transition-colors duration-base hover:text-accent"
    >
      <ArrowLeft
        {...ICON_PROPS}
        className="size-4 transition-transform duration-base ease-out group-hover/back:-translate-x-0.5"
      />
      {label}
    </Link>
  );
}
