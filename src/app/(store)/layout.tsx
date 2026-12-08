import { Suspense } from "react";

import { CartHydrator, WishlistHydrator } from "@/components/commerce";
import { AccountLink, AccountLinkFallback } from "@/components/layout/account-link";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { CartDrawer } from "@/components/layout/cart-drawer";
import { MobileNav } from "@/components/layout/mobile-nav";
import { getNavigationData } from "@/components/layout/navigation-data";
import { RouteChangeEffects } from "@/components/layout/route-change-effects";
import { SearchOverlay } from "@/components/layout/search-overlay";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

/**
 * The storefront shell: announcement bar, sticky header with the mega menu, the page, the footer, and
 * the overlays (cart drawer, search, mobile menu). Navigation data is a cached catalog read, so the
 * shell stays static; the session, cart and wishlist stream in under <Suspense>. Each page renders
 * its own <main id="main">.
 */
export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const navigation = await getNavigationData();

  return (
    <>
      <AnnouncementBar />
      <SiteHeader
        navigation={navigation}
        accountSlot={
          <Suspense fallback={<AccountLinkFallback />}>
            <AccountLink />
          </Suspense>
        }
      />
      {children}
      <SiteFooter categories={navigation.categories} />

      <CartDrawer />
      <SearchOverlay popularProducts={navigation.popularProducts} />
      <MobileNav navigation={navigation} />
      <Suspense fallback={null}>
        <CartHydrator />
      </Suspense>
      <Suspense fallback={null}>
        <WishlistHydrator />
      </Suspense>
      <Suspense fallback={null}>
        <RouteChangeEffects />
      </Suspense>
    </>
  );
}
