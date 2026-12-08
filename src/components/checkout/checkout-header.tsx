import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";

import { ICON_PROPS } from "@/components/ui/icon";
import { Container } from "@/components/ui/layout";
import { Wordmark } from "@/components/ui/wordmark";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";

/**
 * Header of the focused checkout shell: the wordmark (home), a note that says what kind of checkout
 * this is, and the way back to the cart. No navigation and no mega menu: nothing competes with
 * finishing the order. The note says "demo store" rather than naming a payment method, because the
 * payment step states the exact mode the server chose.
 */
export function CheckoutHeader() {
  return (
    <header className="border-b border-line">
      <Container className="grid h-header grid-cols-[1fr_auto] items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
        <Link
          href={routes.home()}
          aria-label={`${STORE.name} home`}
          className="inline-flex min-h-11 items-center justify-self-start transition-opacity duration-base hover:opacity-70"
        >
          <Wordmark className="text-title-sm" />
        </Link>
        <p className="type-label hidden items-center gap-3 text-fg-muted md:flex">
          <Lock {...ICON_PROPS} className="size-3.5 text-accent" />
          <span>Secure checkout</span>
          <span aria-hidden="true" className="h-3 w-px bg-line-strong" />
          <span>Demo store</span>
        </p>
        <Link
          href={routes.cart()}
          className="group/back inline-flex min-h-11 items-center gap-2 justify-self-end text-small font-medium text-fg transition-colors duration-base hover:text-accent"
        >
          <ArrowLeft
            {...ICON_PROPS}
            className="size-4 transition-transform duration-base ease-out group-hover/back:-translate-x-0.5"
          />
          Back to cart
        </Link>
      </Container>
    </header>
  );
}
