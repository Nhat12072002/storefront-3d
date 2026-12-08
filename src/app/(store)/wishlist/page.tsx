import type { Metadata } from "next";
import { Suspense } from "react";

import { BestSellersSection } from "@/components/home/rails/home-rails";
import { PageTransition } from "@/components/motion/page-transition";
import { Container, Section } from "@/components/ui/layout";
import { SheetRule } from "@/components/ui/sheet-rule";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-link";
import { WISHLIST_HEADING_ID, WishlistSkeleton, WishlistView } from "@/components/wishlist/wishlist-view";
import { routes } from "@/config/routes";
import { getCurrentUser } from "@/lib/auth";
import { getWishlist } from "@/server/wishlist";

export const metadata: Metadata = {
  title: "Wishlist",
  robots: { index: false, follow: true },
};

/** Reads the visitor's list (cookie or account), so it streams in under the page's Suspense. */
async function WishlistContent() {
  const [wishlist, user] = await Promise.all([getWishlist(), getCurrentUser()]);
  return <WishlistView wishlist={wishlist} isSignedIn={user !== null} />;
}

/** The saved pieces, then the best sellers to keep browsing. */
export default function WishlistPage() {
  return (
    <PageTransition>
      <main id={MAIN_CONTENT_ID} className="flex-1">
        <Section spacing="none" aria-labelledby={WISHLIST_HEADING_ID} className="pt-4 pb-section-sm md:pt-6">
          <Container>
            <SheetRule
              items={[{ label: "Home", href: routes.home() }, { label: "Wishlist" }]}
              note="Sheet — Wishlist"
              className="mb-10 md:mb-14"
            />
            <Suspense fallback={<WishlistSkeleton />}>
              <WishlistContent />
            </Suspense>
          </Container>
        </Section>
        <BestSellersSection index={1} />
      </main>
    </PageTransition>
  );
}
