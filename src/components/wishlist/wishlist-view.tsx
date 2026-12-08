import { Heart } from "lucide-react";

import { ProductCard } from "@/components/commerce";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { TextLink } from "@/components/ui/text-link";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { padFigure } from "@/lib/utils";
import type { WishlistDTO } from "@/types/cart";

import { WishlistItemActions } from "./wishlist-item-actions";

export const WISHLIST_HEADING_ID = "wishlist-title";

/** Pinned to UTC so the server and the browser print the same day. */
const SAVED_DATE = new Intl.DateTimeFormat(STORE.locale, { day: "numeric", month: "short", timeZone: "UTC" });

function EmptyWishlist() {
  return (
    <div className="mt-10 flex flex-col items-start gap-6 border-t border-line py-16 md:mt-14 md:py-24">
      <p className="max-w-[16ch] text-headline">Nothing saved yet.</p>
      <p className="max-w-[44ch] text-lead text-fg-muted">
        Tap the heart on any piece to keep it here while you decide. The list remembers the colourway you chose.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-6">
        <ButtonLink href={`${routes.shop()}?sort=best-selling`} size="lg">
          Shop best sellers
        </ButtonLink>
        <TextLink href={routes.shop()} variant="standalone">
          See the whole range
        </TextLink>
      </div>
    </div>
  );
}

/** For visitors: the list lives in this browser until they sign in, then it follows the account. */
function GuestNote() {
  return (
    <p className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-fg-muted md:mt-10">
      <Heart {...ICON_PROPS} className="size-4 text-accent" />
      <span>Saved in this browser.</span>
      <TextLink href={routes.signIn(routes.wishlist())}>Sign in to keep the list on every device</TextLink>
    </p>
  );
}

/**
 * The wishlist page body: the count in the heading, then every saved piece as a product card with
 * the day it was saved and what to do next. Signed-out visitors learn where the list is kept.
 */
export function WishlistView({ wishlist, isSignedIn }: { wishlist: WishlistDTO; isSignedIn: boolean }) {
  const count = wishlist.items.length;

  return (
    <>
      <h1 id={WISHLIST_HEADING_ID} className="flex items-baseline gap-4 text-display">
        Wishlist
        <span className="type-label text-fg-muted">
          <span className="type-figure text-fg">{padFigure(count)}</span> saved
        </span>
      </h1>
      {count === 0 ? (
        <EmptyWishlist />
      ) : (
        <>
          {isSignedIn ? null : <GuestNote />}
          <ul
            aria-labelledby={WISHLIST_HEADING_ID}
            className="mt-10 grid grid-cols-2 gap-x-gutter gap-y-14 md:mt-14 lg:grid-cols-3 xl:grid-cols-4"
          >
            {wishlist.items.map((item, index) => (
              <li key={item.id} className="flex flex-col gap-5">
                <ProductCard product={item.product} index={index} headingLevel="h2" />
                <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
                  <p className="type-label text-fg-muted">
                    Saved <time dateTime={item.addedAt}>{SAVED_DATE.format(new Date(item.addedAt))}</time>
                  </p>
                  <WishlistItemActions item={item} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** Stands in for the heading and a row of cards while the list streams in. */
export function WishlistSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-10 md:gap-14">
      <VisuallyHidden>Loading your wishlist</VisuallyHidden>
      <Skeleton className="h-16 w-64 md:h-24 md:w-96" />
      <div className="grid grid-cols-2 gap-x-gutter lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="aspect-square max-lg:nth-[n+3]:hidden" />
        ))}
      </div>
    </div>
  );
}
